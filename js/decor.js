// Bouwstenen en omgeving van IJsvonk: texturen, materialen, terrein, lucht, herkenningspunten en hindernissen.
// Alles wordt in code gemaakt. Alleen beeld: geen spelregels.
import * as THREE from './vendor/three.module.js';
import { DIEREN } from './dieren.js';
import { buiten, kanteling, lokaal, mengRoute, naarWereld, routeHoogte, zijwaarts } from './baan.js';
import { I } from './config.js';
import { landVan, uitwijk, vormNr } from './levels.js';

const { sin, cos, PI, abs, min, max, floor, hypot, round, sign } = Math;
const klem = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
export const glad = (a, b, v) => { const t = klem((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- toeval en ruis
export function toeval(zaad) {
  let a = zaad >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Waarderuis 0..1; met periode p herhaalt hij naadloos.
export function ruis(x, y, p = 0) {
  const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const m = p ? k => ((k % p) + p) % p : k => k;
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
  return mix(mix(hash(x0, y0), hash(x1, y0), u), mix(hash(x0, y1), hash(x1, y1), u), v);
}
// Gradiëntruis voor de texturen: geen zichtbaar blokpatroon.
function golfruis(x, y, p) {
  const xi = floor(x), yi = floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const m = k => ((k % p) + p) % p, d = (i, j) => { const a = hash(m(xi + i) + p * 101, m(yi + j)) * 2 * PI; return cos(a) * (fx - i) + sin(a) * (fy - j); };
  return 0.5 + 0.72 * mix(mix(d(0, 0), d(1, 0), u), mix(d(0, 1), d(1, 1), u), v);
}
function wolk(x, y, okt = 4, p = 0) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < okt; i++) { s += a * ruis(x * f + i * 17, y * f + i * 31, p && p * f); a /= 2; f *= 2; }
  return s / (1 - a * 2);
}
const kam = (x, y, okt = 4) => {        // scherpe ruggen
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < okt; i++) { const r = 1 - abs(2 * ruis(x * f + i * 13, y * f + i * 7) - 1); s += a * r * r; a /= 2; f *= 2; }
  return s;
};

// ---------------------------------------------------------------- texturen
let TEX = null;
function maakTexturen() {
  if (TEX) return TEX;
  const N = 256, r = new Float32Array(N * N), g = new Float32Array(N * N);
  const data = new Uint8Array(N * N * 4), norm = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N;
    let q = 0, b = 0.5; for (const p of [6, 12, 24, 48, 96]) { q += b * golfruis(u * p, v * p, p); b /= 2; }
    r[i] = klem((q / 0.97 - 0.5) * 1.75 + 0.5);
    let k = 0, a = 0.55;
    for (const p of [5, 10, 20]) { k += a * (1 - min(1, 2.6 * abs(golfruis(u * p + 3, v * p + 9, p) - 0.5))); a *= 0.55; }
    g[i] = klem(k);
    data[i * 4] = r[i] * 255; data[i * 4 + 1] = g[i] * 255;
    data[i * 4 + 2] = klem(0.6 * hash(x, y) + 0.4 * ruis(u * 90, v * 90, 90)) * 255;
    data[i * 4 + 3] = klem((0.6 * golfruis(u * 24, v * 24, 24) + 0.4 * golfruis(u * 60, v * 60, 60) - 0.5) * 2 + 0.5) * 255;
  }
  const op = (f, x, y) => f[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, put = (f, k, o) => {
      norm[i + o] = klem((op(f, x - 1, y) - op(f, x + 1, y)) * k + 0.5) * 255;
      norm[i + o + 1] = klem((op(f, x, y - 1) - op(f, x, y + 1)) * k + 0.5) * 255;
    };
    put(r, 5, 0); put(g, 3, 2);
  }
  const maak = d => {
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
  TEX = { ruis: maak(data), norm: maak(norm), atlas: maakAtlas(), tak: maakTak() };
  return TEX;
}

const AB = 2048, AH = 1024;
const CEL = {
  jas: [0, 0, 512, 512], schans: [512, 0, 512, 512], chevron: [1024, 0, 512, 128], start: [1536, 0, 512, 128],
  finish: [1024, 128, 1024, 128], gevaar: [1024, 256, 256, 256], pijl: [1280, 256, 256, 256], kruis: [1536, 256, 256, 256],
  ramen: [1792, 256, 256, 256], hout: [0, 512, 512, 256], metaal: [512, 512, 256, 256], stof: [768, 512, 256, 256],
  wit: [1024, 512, 256, 256], ijs: [1280, 512, 256, 256], golfplaat: [1536, 512, 256, 256], romp: [1792, 512, 256, 256],
  vlek: [512, 768, 256, 256], vonk: [768, 768, 256, 256], vlam: [1024, 768, 256, 256], ster: [1280, 768, 256, 256],
  splits: [1536, 768, 512, 256], splitsDood: [0, 768, 512, 256],
};
function maakAtlas() {
  const c = document.createElement('canvas'); c.width = AB; c.height = AH;
  const g = c.getContext('2d'), rnd = toeval(7);
  g.fillStyle = '#888'; g.fillRect(0, 0, AB, AH);
  const cel = (naam, fn) => {
    const [x, y, w, h] = CEL[naam];
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore();
  };
  const vul = (k, w, h) => { g.fillStyle = k; g.fillRect(0, 0, w, h); };
  const poly = (k, ...p) => { g.fillStyle = k; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const lijn = (k, d, ...p) => { g.strokeStyle = k; g.lineWidth = d; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const korrel = (w, h, n, sterk, len = 1) => {
    for (let i = 0; i < n; i++) { g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${sterk * rnd()})` : `rgba(255,255,255,${sterk * rnd()})`; g.fillRect(rnd() * w - len / 2, rnd() * h, len, 1 + rnd() * 1.5); }
  };
  const stiksel = (k, ...p) => { g.setLineDash([7, 5]); lijn(k, 2, ...p); g.setLineDash([]); };

  cel('jas', (w, h) => {             // u = rondom (midden = rug), v = hoogte
    vul('#1b49c8', w, h);
    for (let y = 0; y < h; y += 64) {  // doorgestikte banen
      const v = g.createLinearGradient(0, y, 0, y + 64);
      v.addColorStop(0, 'rgba(4,14,60,.55)'); v.addColorStop(0.25, 'rgba(120,170,255,.28)'); v.addColorStop(0.6, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(4,14,60,.5)');
      g.fillStyle = v; g.fillRect(0, y, w, 64);
      stiksel('rgba(190,215,255,.55)', [0, y + 4], [w, y + 4]);
    }
    poly('#e9f1fa', [150, 0], [390, 0], [512, 150], [512, 230]);           // schuine schouderbaan: asymmetrisch
    poly('#0d2472', [0, 330], [250, 512], [0, 512]);
    lijn('#ff7a1a', 16, [140, 0], [512, 240]); stiksel('#ffd2a8', [152, -4], [512, 226]); stiksel('#fff', [390, 0], [512, 145]);
    lijn('#ff7a1a', 10, [0, 322], [256, 512]);
    // vonk op de rug
    g.save(); g.translate(238, 262); g.rotate(-0.12);
    poly('#ff7a1a', [14, -92], [-46, 16], [-6, 16], [-22, 92], [48, -20], [6, -20], [34, -92]);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.restore();
    lijn('#0a1c5c', 9, [30, 0], [70, h]); stiksel('#b9c9ee', [40, 0], [80, h]);   // schuine rits voor
    korrel(w, h, 9000, 0.1);
  });
  cel('schans', (w, h) => {           // boven = lip
    vul('#eaf2f9', w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(140,180,215,${0.05 + rnd() * 0.1})`; g.fillRect(rnd() * w, 0, 1 + rnd() * 5, h); }
    for (const x of [0, w - 34]) { g.fillStyle = '#f26a12'; g.fillRect(x, 0, 34, h); for (let y = 0; y < h; y += 64) { g.fillStyle = '#fff'; g.fillRect(x, y, 34, 30); } }
    for (let y = 392; y < 512; y += 58) for (const x of [110, 402]) { g.lineJoin = 'miter'; lijn('#f26a12', 20, [x - 50, y + 44], [x, y], [x + 50, y + 44]); }
    // grote ronde saltopijl
    g.lineCap = 'butt';
    for (const [k, d] of [['#0b2a5c', 74], ['#ff7a1a', 52]]) { g.strokeStyle = k; g.lineWidth = d; g.beginPath(); g.arc(256, 226, 122, PI * 0.72, PI * 2.12); g.stroke(); }
    const punt = (k, o) => poly(k, [372 - 82 - o, 262 - o * 0.6], [372 + 74 + o, 232 - o * 0.4], [392, 352 + o * 1.4]);
    punt('#0b2a5c', 16); punt('#ff7a1a', 0);
    korrel(w, h, 5000, 0.1);
  });
  cel('chevron', (w, h) => {
    vul('#fff6ea', w, h);
    for (let x = -128; x < w + 128; x += 128) poly('#f55f0a', [x, 0], [x + 64, 0], [x + 128, h / 2], [x + 64, h], [x, h], [x + 64, h / 2]);
    g.fillStyle = 'rgba(20,30,60,.35)'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 7, w, 7);
    korrel(w, h, 2500, 0.12, 6);
  });
  cel('gevaar', (w, h) => {
    vul('#ffc40c', w, h);
    for (let x = -256; x < 512; x += 85.33) poly('#15171c', [x, h], [x + 42, h], [x + 42 + h, 0], [x + h, 0]);
    korrel(w, h, 2500, 0.14, 5); g.strokeStyle = '#15171c'; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  });
  const bord = (naam, k, rand, fn) => cel(naam, (w, h) => { vul(rand, w, h); g.fillStyle = k; g.fillRect(14, 14, w - 28, h - 28); fn(w, h); korrel(w, h, 1200, 0.07, 4); });
  bord('pijl', '#0c9a4a', '#f2fff6', () => poly('#ffffff', [92, 36], [164, 36], [164, 118], [222, 118], [128, 224], [34, 118], [92, 118]));
  bord('kruis', '#3a4252', '#c9d2df', () => { lijn('#ff5a3c', 40, [66, 66], [190, 190]); lijn('#ff5a3c', 40, [190, 66], [66, 190]); });
  // Keuzebord: links of rechts om het bos heen. Met schans: rechts loopt dood, daar spring je over het bos.
  const keuze = (naam, schans) => cel(naam, (w, h) => {
    vul('#f4f8ff', w, h); g.fillStyle = '#10245e'; g.fillRect(12, 12, w - 24, h - 24);
    const wijs = (k, x, m) => { g.save(); g.translate(w / 2 + k * x, h / 2); g.scale(k * m, m); poly('#ffffff', [-74, -28], [8, -28], [8, -74], [98, 0], [8, 74], [8, 28], [-74, 28]); g.restore(); };
    const spar = (y, m) => { g.save(); g.translate(256, y); g.scale(m, m); poly('#49a874', [0, 0], [-28, 62], [-12, 62], [-40, 126], [40, 126], [12, 62], [28, 62]); g.fillStyle = '#8a5a34'; g.fillRect(-8, 126, 16, 30); g.restore(); };
    if (!schans) { wijs(-1, 128, 1); wijs(1, 128, 1); spar(46, 1); }
    else {                             // rechts een schans: de sprong gaat over het bos naar de linker route
      wijs(-1, 150, 0.85); spar(96, 0.72);
      poly('#ff7a1a', [476, 214], [360, 214], [360, 138]);
      g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = 22; g.beginPath(); g.moveTo(374, 118); g.quadraticCurveTo(305, -30, 232, 88); g.stroke(); g.lineCap = 'butt';
      poly('#ffffff', [206, 128], [196, 66], [262, 104]);
    }
    korrel(w, h, 1500, 0.07, 4);
  });
  keuze('splits', false); keuze('splitsDood', true);
  const tekst = (t, x, y, px, k) => { g.font = `italic 900 ${px}px "Arial Black", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = k; g.fillText(t, x, y); };
  cel('finish', (w, h) => {
    vul('#10245e', w, h);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#12151d'; g.fillRect(i * 32, j * 32, 32, 32); g.fillRect(w - 192 + i * 32, j * 32, 32, 32); }
    g.fillStyle = '#ff7a1a'; g.fillRect(192, 0, w - 384, 10); g.fillRect(192, h - 10, w - 384, 10);
    tekst('FINISH', w / 2, h / 2 + 5, 100, '#fff');
  });
  cel('start', (w, h) => { vul('#ff7a1a', w, h); poly('#10245e', [0, 0], [90, 0], [40, h], [0, h]); poly('#10245e', [w, 0], [w, h], [w - 90, h], [w - 40, 0]); tekst('IJSVONK', w / 2, h / 2 + 4, 70, '#fff'); });
  cel('ramen', (w, h) => {
    vul('#231d22', w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * 64 + 8, y = j * 64 + 8, a = rnd() < 0.72;
      g.fillStyle = a ? ['#ffd27a', '#ffb84a', '#ffe3a6'][floor(rnd() * 3)] : '#2c3850'; g.fillRect(x, y, 48, 46);
      g.fillStyle = '#231d22'; g.fillRect(x + 22, y, 4, 46); g.fillRect(x, y + 20, 48, 4);
    }
  });
  cel('hout', (w, h) => {
    for (let j = 0; j < 4; j++) {
      g.fillStyle = ['#a06a3a', '#8f5c30', '#ab7443', '#96633a'][j]; g.fillRect(0, j * 64, w, 64);
      for (let i = 0; i < 46; i++) { const y = j * 64 + rnd() * 64, a = rnd() * 4; g.strokeStyle = `rgba(${rnd() < 0.6 ? '60,30,10' : '230,180,120'},${0.1 + rnd() * 0.22})`; g.lineWidth = 0.8 + rnd() * 1.6; g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + sin(x * 0.012 + a) * 3); g.stroke(); }
      g.fillStyle = 'rgba(25,12,4,.85)'; g.fillRect(0, j * 64, w, 4);
      for (const x of [16, w - 16]) { g.fillStyle = '#3b3b40'; g.beginPath(); g.arc(x, j * 64 + 34, 5, 0, 7); g.fill(); }
    }
  });
  cel('metaal', (w, h) => { vul('#c3cad3', w, h); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '60,70,85'},${rnd() * 0.16})`; g.fillRect(rnd() * w - 60, rnd() * h, 60 + rnd() * 160, 1); } });
  cel('stof', (w, h) => { vul('#d9dde4', w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(20,25,40,${((x + y) / 4) % 2 ? 0.2 : 0.05 + rnd() * 0.06})`; g.fillRect(x, y, 4, 4); } });
  cel('wit', (w, h) => { vul('#f4f6f8', w, h); korrel(w, h, 2600, 0.06, 2); });
  cel('ijs', (w, h) => {
    vul('#7fc4e8', w, h);
    for (let i = 0; i < 22; i++) { const x = rnd() * w, y = rnd() * h, v = g.createRadialGradient(x, y, 0, x, y, 70); v.addColorStop(0, `rgba(${rnd() < 0.5 ? '225,246,255' : '40,120,180'},.3)`); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < 16; i++) { let x = rnd() * w, y = rnd() * h; const p = [[x, y]]; for (let k = 0; k < 5; k++) p.push([x += (rnd() - 0.5) * 90, y += (rnd() - 0.5) * 90]); lijn('rgba(240,252,255,.75)', 1 + rnd() * 2, ...p); }
  });
  cel('golfplaat', (w, h) => { for (let x = 0; x < w; x += 16) { const v = g.createLinearGradient(x, 0, x + 16, 0); v.addColorStop(0, '#8f979f'); v.addColorStop(0.5, '#eef2f5'); v.addColorStop(1, '#8f979f'); g.fillStyle = v; g.fillRect(x, 0, 16, h); } korrel(w, h, 1600, 0.12); g.fillStyle = 'rgba(90,60,40,.25)'; for (let i = 0; i < 26; i++) g.fillRect(rnd() * w, h * (0.6 + rnd() * 0.4), 2 + rnd() * 6, h); });
  cel('romp', (w, h) => { vul('#dfe3e8', w, h); for (let y = 0; y < h; y += 64) for (let x = (y / 64 % 2) * 64 - 64; x < w; x += 128) { g.strokeStyle = 'rgba(30,30,40,.4)'; g.lineWidth = 2; g.strokeRect(x, y, 128, 64); } for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(130,70,30,.22)'; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 30 + rnd() * 70); } });
  cel('vlek', (w, h) => { vul('#f2ede4', w, h); for (let i = 0; i < 46; i++) { const x = rnd() * w, y = rnd() * h, r = 5 + rnd() * 10; g.save(); g.translate(x, y); g.rotate(rnd() * 3); g.scale(1.5, 1); g.strokeStyle = '#6b5a4c'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, r, 0.5, 5.4); g.stroke(); g.restore(); } });
  cel('vonk', (w, h) => { vul('#f4f6f8', w, h); poly('#ff7a1a', [150, 14], [62, 140], [118, 140], [92, 242], [200, 104], [138, 104], [176, 14]); });
  cel('vlam', (w, h) => { const v = g.createLinearGradient(0, 0, w, 0); v.addColorStop(0, '#fff'); v.addColorStop(1, '#d8d8d8'); g.fillStyle = v; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const y = i * 56 + 6; g.fillStyle = i % 2 ? '#ffb020' : '#ffe14a'; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(120, y - 26, 130, y + 34, 240, y + 12); g.bezierCurveTo(130, y + 52, 90, y + 30, 0, y + 48); g.fill(); } });
  cel('ster', (w, h) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#ffffff'); v.addColorStop(1, '#a9c4ff'); g.fillStyle = v; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, s = 3 + rnd() * 11; g.fillStyle = '#ffd75a'; g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? s * 0.32 : s, a = k * PI / 4; g.lineTo(x + cos(a) * r, y + sin(a) * r); } g.fill(); } });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function maakTak() {                  // één krans takken: bovenkant dicht met sneeuw, onderkant rafelige naalden
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'), rnd = toeval(41), w = 512, h = 256;
  g.lineCap = 'round';
  g.fillStyle = '#16302c'; g.fillRect(0, 0, w, 96);
  const naald = (x, y, a, l, k, d) => { g.strokeStyle = k; g.lineWidth = d; for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + o + sin(a) * l, y + cos(a) * l); g.stroke(); } };
  const takken = Array.from({ length: 15 }, (_, i) => ({ x: (i + rnd() * 0.6) * w / 15, l: 175 + rnd() * 76, a: (rnd() - 0.5) * 0.24 }));
  for (const laag of [0, 1]) for (const t of takken) for (let s = 0; s < 1; s += 0.028) {
    const x = t.x + sin(t.a) * t.l * s, y = t.l * s, l = 30 * (1.1 - s * 0.72);
    for (const kant of [-1, 1]) naald(x, y, t.a + kant * (0.75 + rnd() * 0.4), l * (0.8 + rnd() * 0.4), laag ? ['#3f6f60', '#5a8c78', '#315a50', '#86aba0'][floor(rnd() * 4)] : '#1d3a37', laag ? 2.4 : 5);
  }
  for (const t of takken) for (let s = 0; s < 0.93; s += 0.02) {   // sneeuwkussens op de takken
    const x = t.x + sin(t.a) * t.l * s + (rnd() - 0.5) * 7, y = t.l * s, r = (14 - s * 7) * (0.65 + rnd() * 0.6);
    if (rnd() < 0.1 + s * 0.25) continue;
    for (const o of [-w, 0, w]) { g.fillStyle = '#b9cfe2'; g.beginPath(); g.ellipse(x + o, y + 3, r, r * 0.8, 0, 0, 7); g.fill(); g.fillStyle = '#f3f8fc'; g.beginPath(); g.ellipse(x + o, y, r * 0.92, r * 0.68, 0, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- geometrie
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3();
const _nm = new THREE.Matrix3(), _k = new THREE.Color();

// Voegt losse vormen samen tot één geometrie met kleur, textuurcel en materiaalwaarden (ruw, metaal, gloed) per punt.
export class Bouwer {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.kl = []; this.mt = []; this.idx = []; this.extra = null; }
  voeg(geo, { pos = [0, 0, 0], rot = [0, 0, 0], schaal = 1, kleur = '#ffffff', cel = 'wit', ruw = 0.75, metaal = 0, gloei = 0, tint = null, uv = [1, 1], extra = 0 } = {}) {
    const s = Array.isArray(schaal) ? schaal : [schaal, schaal, schaal];
    _m.compose(_p.set(...pos), _q.setFromEuler(_e.set(...rot)), _s.set(...s));
    _nm.getNormalMatrix(_m);
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, basis0 = this.pos.length / 3;
    const [cx, cy, cw, ch] = CEL[cel], rand = 5, k = new THREE.Color(kleur);
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i);
      const lx = _p.x, ly = _p.y, lz = _p.z;
      _p.applyMatrix4(_m); _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      this.pos.push(_p.x, _p.y, _p.z); this.nor.push(_n.x, _n.y, _n.z);
      const u = U ? klem(U.getX(i)) * uv[0] : 0.5, v = U ? klem(U.getY(i)) * uv[1] : 0.5;
      this.uv.push((cx + rand + u * (cw - 2 * rand)) / AB, 1 - (cy + rand + (1 - v) * (ch - 2 * rand)) / AH);
      _k.copy(k); if (tint) tint(_k, _p, _n, lx, ly, lz);
      this.kl.push(_k.r, _k.g, _k.b); this.mt.push(ruw, metaal, gloei);
      if (this.extra) this.extra.push(extra);
    }
    const om = s[0] * s[1] * s[2] < 0, ix = geo.index, n = ix ? ix.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
      this.idx.push(basis0 + a, basis0 + (om ? c : b), basis0 + (om ? b : c));
    }
    return this;
  }
  klaar() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('color', f(this.kl, 3)); g.setAttribute('aMat', f(this.mt, 3));
    if (this.extra) g.setAttribute('aSneeuw', f(this.extra, 1));
    g.setIndex(this.idx);
    return g;
  }
}

// Vloeiend oppervlak fn(u, v) -> [x, y, z]; dicht = sluit rond in v.
export function rooster(nu, nv, fn, { dicht = false, om = false } = {}) {
  const pos = [], uv = [], idx = [], b = nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...fn(i / nu, dicht && j === nv ? 0 : j / nv)); uv.push(j / nv, i / nu); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * b + j; if (om) idx.push(a, a + 1, a + b, a + 1, a + b + 1, a + b); else idx.push(a, a + b, a + 1, a + 1, a + b, a + b + 1); }
  if (dicht) {
    let vol = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, c, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
      vol += pos[a] * (pos[c + 1] * pos[d + 2] - pos[c + 2] * pos[d + 1]) - pos[a + 1] * (pos[c] * pos[d + 2] - pos[c + 2] * pos[d]) + pos[a + 2] * (pos[c] * pos[d + 1] - pos[c + 1] * pos[d]);
    }
    if (vol < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (dicht) {
    const N = g.attributes.normal;
    for (let i = 0; i <= nu; i++) {
      const a = i * b, c = a + nv;
      _n.set(N.getX(a) + N.getX(c), N.getY(a) + N.getY(c), N.getZ(a) + N.getZ(c)).normalize();
      N.setXYZ(a, _n.x, _n.y, _n.z); N.setXYZ(c, _n.x, _n.y, _n.z);
    }
  }
  return g;
}
export function blok(b, h, d, r = 0.05, seg = 1) {     // afgeronde doos
  r = min(r, b / 2, h / 2, d / 2);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
  const as = (v, maat) => { const k = round((v + 0.5) * n), hoek = k <= seg ? -1 + k / seg : (k - seg - 1) / seg; return [(k <= seg ? -1 : 1) * (maat / 2 - r), hoek]; };
  for (let i = 0; i < P.count; i++) {
    const [x, u] = as(P.getX(i), b), [y, v] = as(P.getY(i), h), [z, w] = as(P.getZ(i), d);
    const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
    _n.set(u, v, w); if (_n.lengthSq() < 1e-6) _n.set(nx, ny, nz); _n.normalize();
    P.setXYZ(i, x + _n.x * r, y + _n.y * r, z + _n.z * r); N.setXYZ(i, _n.x, _n.y, _n.z);
    const X = P.getX(i) / b, Y = P.getY(i) / h, Z = P.getZ(i) / d;       // textuur volgt de echte maat, niet het rasterpunt
    if (abs(nx) > 0.5) T.setXY(i, 0.5 - nx * Z, 0.5 + Y); else if (abs(ny) > 0.5) T.setXY(i, 0.5 + X, 0.5 - ny * Z); else T.setXY(i, 0.5 + nz * X, 0.5 + Y);
  }
  return g;
}
export const doos = (b, h, d) => new THREE.BoxGeometry(b, h, d);
export const buis = (punten, r, seg = 16, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punten.map(p => new THREE.Vector3(...p))), seg, r, rad);
export const staaf = (r0, r1, h, seg = 10) => new THREE.CylinderGeometry(r1, r0, h, seg);
export function balkTussen(b, a, c, dik, o) {           // rechte ligger tussen twee punten
  const v = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), l = v.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
  return b.voeg(doos(dik, l, dik), { pos: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], rot: [e.x, e.y, e.z], ...o });
}

// ---------------------------------------------------------------- materialen
export const U = {                    // gedeelde uniforms
  uTijd: { value: 0 }, uRots1: { value: new THREE.Color() }, uRots2: { value: new THREE.Color() }, uIjsig: { value: 0 },
  uStrook: { value: new THREE.Vector4(-99, -99, -99, -99) }, uPijl: { value: new THREE.Vector4(-99, -99, -99, -99) },
  uLijnA: { value: new THREE.Vector3() }, uLijnB: { value: new THREE.Vector3() }, uFinish: { value: 1e6 }, uZonKleur: { value: new THREE.Color() },
  uMist: { value: 0.35 }, uMistKleur: { value: new THREE.Color() }, uSneeuw: { value: new THREE.Color(1, 1, 1) }, uGloed: { value: 1 },
  uRoute: { value: 0 },              // route van de slee (0, -1, +1): verf voor wegwijzers alleen op de eigen piste
  uNevel: { value: new THREE.Color() },   // nevel in de diepte van een kloof
};
const GLSL_ROTS = /* glsl */`
uniform sampler2D uRuis, uNorm; uniform vec3 uRots1, uRots2, uSneeuw; uniform float uIjsig;
varying vec3 vWP, vWN;
vec3 rots(vec3 p, out float richel) {
  vec2 q = vec2(p.z * .8 - p.x * .6, p.y);
  vec4 w = texture2D(uRuis, q * vec2(.021, .03));
  float y = p.y + (w.r - .5) * 1.3 + (w.a - .5) * .5;
  vec4 a = texture2D(uRuis, vec2(q.x * .037, y * .21)), b = texture2D(uRuis, q * vec2(.13, .24) + .37), f = texture2D(uRuis, q * .83);
  float band = a.r * .55 + a.a * .45, spleet = texture2D(uRuis, vec2(q.x * .17 + w.r * .12, p.y * .06)).g;
  richel = smoothstep(.56, .72, texture2D(uRuis, vec2(q.x * .03, y * .11 + .5)).r * .7 + f.r * .3);
  vec3 r = mix(uRots1, uRots2, smoothstep(.28, .72, band * .75 + b.r * .25)) * (.6 + .75 * f.a);
  r *= mix(1., .36, smoothstep(.6, .88, spleet)) * mix(1., .6, smoothstep(.7, .95, b.g));
  float zuil = texture2D(uRuis, vec2(q.x * .075 + w.a * .05, p.y * .018)).r, kier = texture2D(uRuis, vec2(q.x * .055 + p.y * .012, p.y * .03 + .4)).g;
  vec3 ij = mix(vec3(.05, .30, .56), vec3(.50, .81, .95), smoothstep(.25, .72, zuil * .65 + w.r * .2 + band * .15));
  ij = mix(ij, vec3(.03, .22, .47), smoothstep(.80, .97, kier) * .7) + vec3(.35, .3, .2) * smoothstep(.72, .8, kier) * (1. - smoothstep(.8, .88, kier));
  return mix(r, ij, uIjsig);
}
vec3 stoot(vec3 n, vec3 p, float vlakS, float steilS, float k) {
  vec2 a = texture2D(uNorm, p.xz * vlakS).rg - .5;
  vec2 c = texture2D(uNorm, vec2(p.z * .8 - p.x * .6, p.y) * mix(vec2(.45, 1.5), vec2(.34, .12), uIjsig) * steilS).ba - .5;
  float s = smoothstep(.25, .6, 1. - n.y);
  vec3 t = normalize(vec3(-n.z, 0., n.x) + vec3(1e-4, 0., 0.));
  return normalize(n + mix(vec3(a.x, 0., a.y) * k, (t * c.x + vec3(0., c.y * 1.4, 0.)) * mix(2.1, .9, uIjsig), s));
}`;
const WERELD_V = `#include <begin_vertex>
  vec4 wp4 = vec4(transformed, 1.); vec3 wn3 = objectNormal;
  #ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4; wn3 = mat3(instanceMatrix) * wn3;
  #endif
  vWP = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn3);`;

let MAT = null;
export function materialen() {
  if (MAT) return MAT;
  const T = maakTexturen();
  U.uRuis = { value: T.ruis }; U.uNorm = { value: T.norm };
  const haak = (m, sleutel, fn) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); fn(s); }; m.customProgramCacheKey = () => sleutel; return m; };
  const vervang = (s, soort, naar) => { for (const [a, b] of naar) { if (!s[soort].includes(a)) throw new Error('shader: ' + a); s[soort] = s[soort].replace(a, b); } };

  const grond = haak(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), 'grond', s => {
    vervang(s, 'vertexShader', [
      // aBaan = (x binnen de eigen route, z, afstand tot het routemidden: buiten de piste minstens 4,6 + afstand tot de rand, route -1/0/+1)
      ['#include <common>', '#include <common>\nattribute vec4 aBaan; attribute vec2 aLicht; varying vec4 vBaan; varying vec2 vLicht; varying vec3 vWP, vWN;'],
      ['#include <begin_vertex>', WERELD_V + '\nvBaan = aBaan; vLicht = aLicht;'],
    ]);
    vervang(s, 'fragmentShader', [
      ['#include <common>', `#include <common>
varying vec4 vBaan; varying vec2 vLicht; uniform vec4 uStrook, uPijl; uniform vec3 uLijnA, uLijnB, uZonKleur; uniform float uFinish, uTijd, uRoute;
${GLSL_ROTS}
float strook(vec4 b, float z0, float z1) {
  float ax = b.z, a = smoothstep(z0, z0 + .25, b.y) * (1. - smoothstep(z1 - .25, z1, b.y)) * (1. - smoothstep(4.25, 4.45, ax));
  return a;
}
float pijl(vec4 b, float z0, float z1, vec3 l) {
  float lx = abs(b.x) < 1.5 ? 0. : 3. * sign(b.x), aan = lx < -1. ? l.x : lx > 1. ? l.z : l.y;
  if (aan < .5 || b.y < z0 || b.y > z1) return 0.;
  vec2 p = vec2(abs(b.x - lx), mod(b.y - z0, 4.6));
  float f = fwidth(p.x) + .02;
  float kop = (1. - smoothstep(-f, f, p.x - (3.3 - p.y) * .66)) * step(1.9, p.y);
  float steel = (1. - smoothstep(-f, f, p.x - .26)) * step(.7, p.y) * step(p.y, 1.95);
  return max(kop, steel);
}`],
      ['#include <map_fragment>', `
  vec3 wn = normalize(vWN); float ax = vBaan.z, afst = length(vViewPosition), dicht = 1. - smoothstep(6., 34., afst);
  vec4 r1 = texture2D(uRuis, vWP.xz * .019), r2 = texture2D(uRuis, vWP.zx * .13 + .21), r3 = texture2D(uRuis, vWP.xz * .83);
  float piste = 1. - smoothstep(4.45, 4.75, ax), richel;
  vec3 rk = rots(vWP, richel);
  float steil = 1. - wn.y;
  float rotsig = smoothstep(.3, .42, steil + (r2.r - .5) * .3 + (r3.a - .5) * .16) * smoothstep(5.8, 7.6, ax);
  rotsig *= 1. - richel * (1. - uIjsig * .5) * smoothstep(1., .55, steil);
  vec3 sn = mix(vec3(.80, .87, .95), vec3(.95, .97, .99), smoothstep(.25, .75, r1.r * .5 + r2.r * .5)) * uSneeuw;
  sn *= .93 + .1 * r3.r;
  // ijs in het midden: lange, onregelmatige banen in de rijrichting
  vec4 y1 = texture2D(uRuis, vec2(vBaan.x * .16, vBaan.y * .017)), y2 = texture2D(uRuis, vec2(vBaan.x * .9 + 3., vBaan.y * .045));
  float ijs = piste * smoothstep(.44, .7, y1.r * .75 + y2.r * .35 + .12 * (1. - ax / 4.4)) * (1. - smoothstep(3.2, 4.5, ax));
  float kras = smoothstep(.62, .85, texture2D(uRuis, vec2(vBaan.x * 2.6, vBaan.y * .03)).g);
  vec3 ijsK = mix(vec3(.30, .58, .78), vec3(.60, .82, .93), y2.r) + kras * .16;
  sn = mix(sn, ijsK, ijs * .8);
  // geprepareerde ribbels, alleen dichtbij
  float rib = sin(vBaan.x * 42.) * piste * (1. - ijs) * (1. - smoothstep(5., 20., afst));
  sn *= 1. + rib * .035;
  vec3 grondK = mix(sn, rk, rotsig);
  // oranje springstrook en groene pijlen: verf in de sneeuw
  float slijt = .9 + .1 * smoothstep(.3, .55, r3.r), pz = fract((vBaan.y + (ax - 2.2) * .55) / 1.7), fz = fwidth((vBaan.y) / 1.7) + .02;
  float eigen = step(-.5, vBaan.w * uRoute);   // niet op de andere route
  float ss = max(strook(vBaan, uStrook.x, uStrook.y), strook(vBaan, uStrook.z, uStrook.w)) * eigen;
  float chev = smoothstep(0., fz, pz) * (1. - smoothstep(.44, .44 + fz, pz));
  ss *= max(chev, smoothstep(3.95, 4.05, ax)); grondK = mix(grondK, vec3(1., .2, .012), ss * slijt * .95);
  float pp = max(pijl(vBaan, uPijl.x, uPijl.y, uLijnA), pijl(vBaan, uPijl.z, uPijl.w, uLijnB)) * eigen * piste;
  grondK = mix(grondK, vec3(.0, .42, .13), pp * slijt * .95);
  float fin = step(uFinish, vBaan.y) * step(vBaan.y, uFinish + 2.4) * piste;
  grondK = mix(grondK, vec3(mod(floor(vBaan.x / .8) + floor((vBaan.y - uFinish) / .8), 2.) * .9 + .03), fin * .92);
  float verf = max(max(ss, pp), fin);
  diffuseColor.rgb = grondK;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.92, .22 + .3 * y2.a, ijs * (1. - verf)), mix(.85, .24, uIjsig), rotsig);'],
      ['#include <normal_fragment_maps>', `{
    float zacht = mix(.55, .16, piste) * (1. - ijs * .7);
    vec3 n = stoot(wn, vWP, .16, .17, zacht);
    vec2 fijn = texture2D(uNorm, mat2(.8, .6, -.6, .8) * vWP.xz * .74).rg + texture2D(uNorm, mat2(.3, -.95, .95, .3) * vWP.xz * .39).rg - 1.;
    n = normalize(n + vec3(fijn.x, 0., fijn.y) * .34 * dicht * (1. - ijs) * (1. - rotsig) + vec3(cos(vBaan.x * 42.) * .1, 0., 0.) * piste * (1. - ijs) * (1. - smoothstep(4., 16., afst)));
    normal = normalize((viewMatrix * vec4(n, 0.)).xyz);
  }`],
      ['#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directDiffuse *= vLicht.x; reflectedLight.directSpecular *= vLicht.x;
  reflectedLight.indirectDiffuse *= vLicht.y; reflectedLight.indirectSpecular *= vLicht.y;
  // glinstering: losse kristallen die per kijkhoek oplichten
  float kr = texture2D(uRuis, vWP.xz * 1.9).b;
  float gl = fract(kr * 9. + dot(normalize(cameraPosition - vWP), vec3(3.1, 7.3, 2.7)) * 3.);
  totalEmissiveRadiance += uZonKleur * smoothstep(.972, 1., gl) * step(.55, kr) * (1. - smoothstep(4., 30., afst)) * (1. - ijs) * (1. - rotsig) * (1. - verf) * (.25 + .75 * vLicht.x) * .55;
  totalEmissiveRadiance += grondK * verf * (.10 + .06 * sin(uTijd * 6.)) * step(fin, .5);`],
    ]);
  });

  const steen = haak(new THREE.MeshStandardMaterial({ roughness: 1 }), 'steen', s => {
    vervang(s, 'vertexShader', [['#include <common>', '#include <common>\nvarying vec3 vWP, vWN;'], ['#include <begin_vertex>', WERELD_V]]);
    vervang(s, 'fragmentShader', [
      ['#include <common>', '#include <common>\n' + GLSL_ROTS],
      ['#include <map_fragment>', `float richel; vec3 wn = normalize(vWN), rk = rots(vWP, richel); vec4 r2 = texture2D(uRuis, vWP.xz * .4);
  float kap = smoothstep(.42, .6, wn.y + (r2.r - .5) * .5); diffuseColor.rgb = mix(rk, vec3(.9, .94, .98) * uSneeuw, kap);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.85, .2, uIjsig), .92, kap);'],
      ['#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(stoot(wn, vWP, .4, .4, .5), 0.)).xyz);'],
    ]);
  });

  // Helder ijs met diepte: twee lagen barsten met verschuiving, lichte randen en een sneeuwkap (aSneeuw = 1).
  const ijs = haak(new THREE.MeshStandardMaterial({ roughness: 0.1, vertexColors: true, envMapIntensity: 1.25 }), 'ijs', s => {
    vervang(s, 'vertexShader', [['#include <common>', '#include <common>\nattribute float aSneeuw; varying float vSn; varying vec3 vWP, vWN;'], ['#include <begin_vertex>', WERELD_V + '\nvSn = aSneeuw;']]);
    vervang(s, 'fragmentShader', [
      ['#include <common>', '#include <common>\nvarying float vSn;\n' + GLSL_ROTS],
      ['#include <color_fragment>', `
  vec3 wn = normalize(vWN), W = normalize(cameraPosition - vWP); float baanM = smoothstep(-.2, -.7, vSn), sn = smoothstep(.35, .65, max(vSn, 0.) + (texture2D(uRuis, vWP.xz * .7).r - .5) * .5);
  vec3 a3 = pow(abs(wn), vec3(5.)); a3 /= a3.x + a3.y + a3.z;
  vec3 dp = vWP - W * .55;
  #define TRI(p, k) (texture2D(uRuis, p.zy * k) * a3.x + texture2D(uRuis, p.xz * k) * a3.y + texture2D(uRuis, p.xy * k) * a3.z)
  vec4 t1 = TRI(vWP, .31), t2 = TRI(dp, .23), t3 = TRI(dp, .07);
  vec4 b1 = texture2D(uRuis, vec2((vWP.z + vWP.x) * .42, vWP.y * .035)), b2 = texture2D(uRuis, vec2((dp.z + dp.x) * 1.3, dp.y * .06 + .3));
  t1 = mix(t1, b2, baanM); t2 = mix(t2, b1, baanM); t3 = mix(t3, b1, baanM);
  float rand = pow(1. - clamp(dot(wn, W), 0., 1.), 2.2);
  vec3 ij = mix(vec3(.02, .19, .42), vec3(.30, .68, .90), smoothstep(.2, .8, t2.r * .6 + t3.r * .4));
  ij += vec3(.55, .75, .8) * smoothstep(.70, .92, t2.g) * .45 + vec3(.8, .9, .95) * smoothstep(.74, .93, t1.g) * .55;
  ij = mix(ij, vec3(.78, .94, 1.), rand * (.65 - .5 * baanM)) * vColor;
  diffuseColor.rgb = mix(ij, vec3(.92, .95, .99) * uSneeuw, sn);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.08 + .22 * t1.r, .9, smoothstep(-1.1, -1.8, vSn)), .95, sn);'],
      ['#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(wn + (vec3(t1.r, t1.a, t1.g) - .5) * mix(.35, .25, sn)), 0.)).xyz);'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += ij * (1. - sn) * (.10 + .22 * smoothstep(.45, .8, t2.r));'],
    ]);
  });

  const ijsDubbel = ijs.clone(); ijsDubbel.side = THREE.DoubleSide; ijsDubbel.onBeforeCompile = ijs.onBeforeCompile; ijsDubbel.customProgramCacheKey = ijs.customProgramCacheKey;

  const dingShader = ver => s => {
    vervang(s, 'vertexShader', [['#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat; varying float vLY;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vLY = position.y;'],
      ['#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n if (aMat.y >= 0.) vColor *= instanceColor;\n#endif']]);
    vervang(s, 'fragmentShader', [
      ['#include <common>', '#include <common>\nvarying vec3 vMat; varying float vLY; uniform float uMist, uGloed; uniform vec3 uMistKleur;'],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = max(0., vMat.y);'],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMat.z * uGloed;'],
    ]);
    if (ver) vervang(s, 'fragmentShader', [['#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uMistKleur, mix(1., uMist * (1. - min(.8, vMat.z * .4)), smoothstep(-6., 30., vLY)));']]);
  };
  const ding = haak(new THREE.MeshStandardMaterial({ map: T.atlas, vertexColors: true, roughness: 1, metalness: 1 }), 'ding', dingShader(false));
  const dingVer = haak(new THREE.MeshStandardMaterial({ map: T.atlas, vertexColors: true, roughness: 1, metalness: 1, fog: false, side: THREE.DoubleSide }), 'dingver', dingShader(true));

  const boom = new THREE.MeshStandardMaterial({ map: T.tak, vertexColors: true, roughness: 1, alphaTest: 0.42, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  const boomSchaduw = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: T.tak, alphaTest: 0.42, side: THREE.DoubleSide });
  const stof = haak(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 'stof', s => {
    vervang(s, 'vertexShader', [
      ['#include <common>', '#include <common>\nuniform float uTijd;'],
      ['#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
    float fase = instanceMatrix[3].z * .7 + instanceMatrix[3].x;
  #else
    float fase = 0.;
  #endif
  float wapper = uv.x * uv.x * .35 + uv.x * .15;
  transformed.z += sin(uv.x * 6.5 - uTijd * 9. + fase + uv.y) * wapper * .55;
  transformed.y += cos(uv.x * 5. - uTijd * 7.5 + fase) * wapper * .22 - uv.x * uv.x * .06;`],
    ]);
  });
  // Nevel in de diepte van een kloof: doorschijnende lagen die traag schuiven. Kleur per gebied (uNevel), recht naar het scherm.
  const nevel = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uRuis: U.uRuis, uTijd: U.uTijd, uNevel: U.uNevel },
    vertexShader: 'attribute vec3 color; varying vec3 vP; varying float vDicht; void main() { vDicht = color.r; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: 'varying vec3 vP; varying float vDicht; uniform sampler2D uRuis; uniform float uTijd; uniform vec3 uNevel; void main() { float n = texture2D(uRuis, vP.xz * .045 + uTijd * .006).r * .6 + texture2D(uRuis, vP.zx * .11 - uTijd * .009).a * .4; gl_FragColor = vec4(uNevel, (.07 + .33 * smoothstep(.2, .8, n)) * smoothstep(0., 1., vDicht)); }',
  });
  MAT = { grond, steen, ijs, ijsDubbel, ding, dingVer, boom, boomSchaduw, stof, nevel };
  // Gedeelde materialen blijven bestaan; levelgebonden geometrie wordt per level opgeruimd.
  return MAT;
}

// ---------------------------------------------------------------- strooisel: veel gelijke dingen in één tekenopdracht
const _c = new THREE.Color();
export class Strooi {
  constructor(geo, mat, items, { achter = 14, ver = 215, schaduw = 0, ontvang = false, diepte = null, max: grens = 0 } = {}) {
    items.sort((a, b) => a.z - b.z);
    this.items = items; this.n = items.length; this.achter = achter; this.ver = ver; this.schaduw = schaduw;
    this.bron = new Float32Array(this.n * 16);
    let grootste = 0;
    for (let i = 0, j = 0; i < this.n; i++) { items[i].m.toArray(this.bron, i * 16); while (items[i].z - items[j].z > achter + ver) j++; grootste = max(grootste, i - j + 1); }
    if (grens) grootste = min(grootste, grens);
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, max(1, grootste));
    this.grens = grootste; this.kl = null;
    if (items.some(i => i.kleur)) {
      this.kl = new Float32Array(this.n * 3);
      items.forEach((it, i) => _c.set(it.kleur || '#fff').toArray(this.kl, i * 3));
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max(1, grootste) * 3), 3);
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.receiveShadow = ontvang; m.castShadow = schaduw > 0;
    if (diepte) m.customDepthMaterial = diepte;
    this.i0 = this.i1 = -1; this.nS = 0; m.count = 0; m.visible = false;
    m.onBeforeShadow = () => { m.count = this.nS; };
    m.onAfterShadow = () => { m.count = this.i1 - this.i0; };
  }
  werk(z) {
    let a = 0, b;
    while (a < this.n && this.items[a].z < z - this.achter) a++;
    b = a; let s = a;
    while (b < this.n && this.items[b].z <= z + this.ver && b - a < this.grens) { if (this.items[b].z <= z + this.schaduw) s = b + 1; b++; }
    this.nS = s - a;
    const m = this.mesh;
    m.castShadow = this.nS > 0;
    if (a === this.i0 && b === this.i1) return;
    this.i0 = a; this.i1 = b; m.count = b - a; m.visible = b > a;
    const d = m.instanceMatrix.array, n = (b - a) * 16, o = a * 16;
    for (let i = 0; i < n; i++) d[i] = this.bron[o + i];
    m.instanceMatrix.needsUpdate = true;
    if (this.kl) { const e = m.instanceColor.array; for (let i = 0; i < (b - a) * 3; i++) e[i] = this.kl[a * 3 + i]; m.instanceColor.needsUpdate = true; }
  }
  zet(i, matrix) {
    matrix.toArray(this.bron, i * 16);
    if (i >= this.i0 && i < this.i1) { matrix.toArray(this.mesh.instanceMatrix.array, (i - this.i0) * 16); this.mesh.instanceMatrix.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- pad: vlotte opzoektabel voor de baanvorm
export function maakPad(level) {
  // Per meter: plek en richting van de middellijn, kromming, uitwijk van de routes en de hoogte van de linker en rechter route.
  const Z0 = -60, N = 9, n = Math.ceil(level.lengte + 330 - Z0), P = new Float32Array(n * N), w = {};
  for (let i = 0; i < n; i++) {
    const z = Z0 + i; naarWereld(level, z, 0, 0, w); w.y -= routeHoogte(level, z, 0);
    P.set([w.x, w.y, w.z, cos(w.hoek), sin(w.hoek), w.kromming, uitwijk(level, z), routeHoogte(level, z, -99), routeHoogte(level, z, 99)], i * N);
  }
  const f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), o = new THREE.Vector3();
  const pad = {
    punt(z, x, h, uit) {
      const s = klem(z - Z0, 0, n - 1.001), i = floor(s) * N, t = s - floor(s);
      const c = mix(P[i + 3], P[i + 12], t), q = mix(P[i + 4], P[i + 13], t), kr = mix(P[i + 5], P[i + 14], t), uw = mix(P[i + 6], P[i + 15], t);
      if (uw > 0) {                    // in een splitsing: eigen hoogte en eigen schuine bocht per route
        const hl = mix(P[i + 7], P[i + 16], t), hr = mix(P[i + 8], P[i + 17], t);
        h += (hl === hr ? hl : hl + (hr - hl) * mengRoute(x)) + kanteling(kr, lokaal(x, uw));
      } else h += kanteling(kr, x);
      x = zijwaarts(kr, x);
      return uit.set(mix(P[i], P[i + 9], t) + c * x, mix(P[i + 1], P[i + 10], t) + h, mix(P[i + 2], P[i + 11], t) + q * x);
    },
    uitwijk(z) { const s = klem(z - Z0, 0, n - 1.001), i = floor(s) * N; return mix(P[i + 6], P[i + 15], s - floor(s)); },
    // Stand van een voorwerp op de baan: rechts = +x, omhoog = +y, vooruit = -z; vlak = zonder helling.
    matrix(z, x, h, uit, vlak = false) {
      pad.punt(z - 0.6, x, 0, o); pad.punt(z + 0.6, x, 0, f).sub(o); if (vlak) f.y = 0; f.normalize();
      r.set(-f.z, 0, f.x).normalize();
      if (!vlak) { pad.punt(z, x - 0.5, 0, o); pad.punt(z, x + 0.5, 0, r).sub(o); r.addScaledVector(f, -r.dot(f)).normalize(); }   // mee met de schuine bocht
      u.crossVectors(r, f);
      pad.punt(z, x, h, o);
      return uit.makeBasis(r, u, f.negate()).setPosition(o);
    },
  };
  return pad;
}

// ---------------------------------------------------------------- gebieden: licht, lucht en landschapsvorm
// Eén rij per gebied: licht en lucht. De vorm van het landschap (bergen, baken, decor) komt uit landVan(g) (spec 2.2 §1).
// ver = waas over het verre baken, gloei = sterkte van lichtgevende delen, lamp = gloed rond lampen, vlok = kleur van de
// vallende sneeuw, spoor = [donker, licht] van het glijspoor, stuif = opspattende sneeuw. Alleen waar het afwijkt:
// nacht = sterkte van het noorderlicht, licht3 = zijn drie kleuren (voet, midden, top), ster = sterren, maan = volle maan op
// gloedPlek, paal = [staaf, gloed] van lichtgevende pistepalen, bergWaas = waas over de verre en de nabije bergketen,
// vlokMaat / vlokWind / vlokVal = grootte, zijwind en valsnelheid van de vlokken (vlokVal < 0: ze stijgen, als vonken).
export const SFEER = [
  { // 0 Blauwe gletsjer, ochtend
    zenit: '#2a78c2', midden: '#7dbbe6', kim: '#d5e8f3', mist: 0.0068, zon: [-0.74, 0.52, 0.42], zonK: '#ffe6c4', zonS: 3.1, hemelK: '#a9d0f2', grondK: '#dbe8f2', hemi: 0.75, omg: 0.75,
    gloed: '#fff1d2', gloedPlek: [-0.75, 0.25, -0.62], wolk: 0.75, wolkK: '#ffffff', rots1: '#3f5a70', rots2: '#8aa5b8', ijsig: 1, sneeuw: '#ffffff', belicht: 0.92,
    bergZon: '#fff4e2', bergSchaduw: '#7fa9cf', bergRots: '#58738f',
    ver: 0.42, gloei: 0.7, lamp: 0.45, vlok: '#ffffff', spoor: ['#6f9cc4', '#ffffff'], stuif: '#ffffff',
  },
  { // 1 Avondhaven, schemering
    zenit: '#16284f', midden: '#4a5f8f', kim: '#e8a57c', mist: 0.0070, zon: [-0.80, 0.34, 0.20], zonK: '#ffa46a', zonS: 2.3, hemelK: '#7ba6e2', grondK: '#8790b0', hemi: 0.85, omg: 0.62,
    gloed: '#ffb060', gloedPlek: [-0.55, 0.04, -0.85], wolk: 0.8, wolkK: '#ff9c78', rots1: '#3b3a48', rots2: '#7a7382', ijsig: 0, sneeuw: '#eef4ff', belicht: 1.0,
    bergZon: '#ffb48c', bergSchaduw: '#5a628f', bergRots: '#4a4c72',
    ver: 0.4, gloei: 1, lamp: 1, vlok: '#ffe9dc', spoor: ['#5c6594', '#e0d2dc'], stuif: '#eedfe8',
  },
  { // 2 Watervalravijn, laag gouden licht
    zenit: '#3f7fae', midden: '#a9c6cf', kim: '#f6dcae', mist: 0.0072, zon: [-0.62, 0.44, 0.66], zonK: '#ffcb7e', zonS: 3.7, hemelK: '#9cc2e2', grondK: '#cdb796', hemi: 0.62, omg: 0.62,
    gloed: '#ffe2a0', gloedPlek: [-0.35, 0.16, -0.92], wolk: 0.55, wolkK: '#fff0cf', rots1: '#5a504c', rots2: '#b7a592', ijsig: 0, sneeuw: '#fffaf2', belicht: 0.95,
    bergZon: '#ffe3ad', bergSchaduw: '#87a0b4', bergRots: '#7d7468',
    ver: 0.5, gloei: 0.7, lamp: 0.5, vlok: '#fff6e2', spoor: ['#8fa0ae', '#fff6e4'], stuif: '#fff8ea',
  },
  { // 3 Noorderlicht, nacht
    zenit: '#050d24', midden: '#0d2244', kim: '#1d4560', mist: 0.0068, zon: [-0.66, 0.60, 0.40], zonK: '#a9ccff', zonS: 1.55, hemelK: '#4d8fae', grondK: '#2c4a6c', hemi: 0.8, omg: 1.0,
    gloed: '#3fd9a4', gloedPlek: [0.1, 0.1, -1], wolk: 0, wolkK: '#0b1c36', rots1: '#33445f', rots2: '#7289a8', ijsig: 0, sneeuw: '#e6f1ff', belicht: 1.15,
    bergZon: '#7fb8c8', bergSchaduw: '#16304c', bergRots: '#10243c', bergWaas: [0.5, 0.3],
    ver: 0.35, gloei: 1.5, lamp: 1, vlok: '#cfe4ff', spoor: ['#3d6c97', '#86a9c8'], stuif: '#a9cbe8',
    nacht: 1, ster: 1, paal: ['#5dffd0', '#3fffc8'],
  },
  // --- 2.2: dezelfde vier landschappen in nieuw licht. De mist is nergens dichter dan in gebied 3 (0,0068).
  { // 4 Ochtendgloed (gletsjer): lage roze-oranje zon, lange schaduwen, warme sneeuw
    zenit: '#5c70ba', midden: '#f0a4aa', kim: '#ffd0a2', mist: 0.0066, zon: [-0.72, 0.30, 0.50], zonK: '#ffb686', zonS: 3.4, hemelK: '#c8b2e8', grondK: '#f0cab8', hemi: 0.8, omg: 0.7,
    gloed: '#ffd28c', gloedPlek: [-0.6, 0.08, -0.8], wolk: 0.6, wolkK: '#ffc2b2', rots1: '#5a5472', rots2: '#b99aaa', ijsig: 1, sneeuw: '#ffe8da', belicht: 0.95,
    bergZon: '#ffc8a4', bergSchaduw: '#8e84c2', bergRots: '#6e6288',
    ver: 0.45, gloei: 0.8, lamp: 0.5, vlok: '#ffe2d2', spoor: ['#8f7fb2', '#fff0e4'], stuif: '#ffeee4',
  },
  { // 5 Stormhaven (haven): donkergrijze lucht, dichte sneeuwval, koud staalblauw licht, havenlampen
    zenit: '#151c26', midden: '#39444f', kim: '#73849a', mist: 0.0068, zon: [-0.55, 0.62, 0.30], zonK: '#b6cbe8', zonS: 1.5, hemelK: '#9cb4d4', grondK: '#4a586c', hemi: 1.05, omg: 0.8,
    gloed: '#8ea2ba', gloedPlek: [-0.5, 0.3, -0.8], wolk: 1, wolkK: '#525e6c', rots1: '#2c3440', rots2: '#66727f', ijsig: 0, sneeuw: '#dce6f2', belicht: 1.0,
    bergZon: '#8294a8', bergSchaduw: '#3c4a5c', bergRots: '#2e3846', bergWaas: [0.75, 0.5],
    ver: 0.6, gloei: 1.6, lamp: 1.6, vlok: '#eef4fb', vlokMaat: 2.6, vlokWind: 5, vlokVal: 1.6, spoor: ['#4a5f7a', '#c4d2e0'], stuif: '#d4e0ec',
  },
  { // 6 Nevelkloof (ravijn): witblauwe nevel in de diepte, zachte bleke zon
    zenit: '#7ea6c8', midden: '#c2d6e4', kim: '#eaf2f8', mist: 0.0068, zon: [-0.5, 0.66, 0.5], zonK: '#fff4e0', zonS: 2.0, hemelK: '#cfe2f2', grondK: '#b8cad8', hemi: 1.05, omg: 0.7,
    gloed: '#ffffff', gloedPlek: [-0.3, 0.3, -0.9], wolk: 0.9, wolkK: '#f4f8fc', rots1: '#4e5a66', rots2: '#a3b2bf', ijsig: 0, sneeuw: '#f2f8ff', belicht: 0.95,
    bergZon: '#f2f7fb', bergSchaduw: '#a9c0d4', bergRots: '#7f93a6', bergWaas: [0.88, 0.62],
    ver: 0.78, gloei: 0.8, lamp: 0.5, vlok: '#ffffff', spoor: ['#7f9cb8', '#ffffff'], stuif: '#ffffff',
  },
  { // 7 Maanvallei (noorderlichtland): volle maan, helder koud licht, sterren, bijna geen noorderlicht
    zenit: '#040b22', midden: '#0e2148', kim: '#2c4a78', mist: 0.0064, zon: [-0.45, 0.70, 0.40], zonK: '#d6e4ff', zonS: 2.3, hemelK: '#6f8fd0', grondK: '#22365c', hemi: 0.75, omg: 0.9,
    gloed: '#f4f7ff', gloedPlek: [0.4, 0.14, -0.9], wolk: 0, wolkK: '#0b1c36', rots1: '#2c3a58', rots2: '#7c8fb4', ijsig: 0, sneeuw: '#dfeaff', belicht: 1.2,
    bergZon: '#9fb6e0', bergSchaduw: '#1a2c52', bergRots: '#16264a', bergWaas: [0.42, 0.24],
    ver: 0.3, gloei: 1.4, lamp: 0.9, vlok: '#dbe8ff', spoor: ['#3a5c98', '#a9c0e8'], stuif: '#c4d6f4',
    nacht: 0.1, ster: 1.5, maan: 1, paal: ['#bcd8ff', '#9fc4ff'],
  },
  { // 8 Gouden ravijn (ravijn): gouden avondzon, oranje rotswanden, paarse schaduw
    zenit: '#4a3f8c', midden: '#d98a8c', kim: '#ffc470', mist: 0.0066, zon: [-0.68, 0.30, 0.56], zonK: '#ffab45', zonS: 3.9, hemelK: '#9a86e0', grondK: '#7a5a96', hemi: 0.7, omg: 0.6,
    gloed: '#ffd070', gloedPlek: [-0.4, 0.08, -0.9], wolk: 0.5, wolkK: '#ffb070', rots1: '#8a3a1c', rots2: '#e8913f', ijsig: 0, sneeuw: '#fff0d8', belicht: 0.98,
    bergZon: '#ffb866', bergSchaduw: '#6f55a6', bergRots: '#a8522a',
    ver: 0.5, gloei: 0.9, lamp: 0.7, vlok: '#ffe2b0', spoor: ['#7a5a9c', '#ffe9c8'], stuif: '#ffeed6',
  },
  { // 9 Vonkentop (gletsjer): diepe nacht, oranje-paars noorderlicht, vonken in de lucht
    zenit: '#06031a', midden: '#180a30', kim: '#3d1c48', mist: 0.0064, zon: [-0.6, 0.62, 0.42], zonK: '#ffc4a0', zonS: 1.7, hemelK: '#8f66c8', grondK: '#3a2452', hemi: 0.85, omg: 1.0,
    gloed: '#ff8a3c', gloedPlek: [0.1, 0.1, -1], wolk: 0, wolkK: '#120820', rots1: '#3a2c50', rots2: '#8a6fa0', ijsig: 1, sneeuw: '#f0e4ff', belicht: 1.2,
    bergZon: '#c890c0', bergSchaduw: '#2a1640', bergRots: '#1c0e30', bergWaas: [0.5, 0.3],
    ver: 0.35, gloei: 1.5, lamp: 1, vlok: '#ffb050', vlokMaat: 2, vlokWind: 0.6, vlokVal: -0.7, spoor: ['#5a3c88', '#b89ad8'], stuif: '#d8c4f0',
    nacht: 1.15, ster: 1, licht3: [[1, 0.5, 0.1], [1, 0.25, 0.3], [0.62, 0.22, 0.9]], paal: ['#ff9a3c', '#ff8a2a'],
  },
];

const HALF = 4.6;                     // halve pistebreedte
const KLOOF = 8.7;                    // halve breedte van de kloof
const BINNEN = 5.4;                   // kloof op één route: zover loopt het gat naar het bos tussen de routes (een kolom uit BIN)
const GEUL = 9;                       // m: zover naast het gat loopt de kloof als een geul het land in
const NEUS = 1.6, EIND = 6;           // als in baan.js: punt van het bos op het keuzepunt, einde van een doodlopende piste achter zijn schans
const splitsingBij = (level, z) => { for (const sp of level.splitsingen ?? []) if (z > sp.zA && z < sp.zE) return sp; return null; };
// Stroken [z0, z1] waar de slee van een doodlopende route naar de andere vliegt: daar blijft alles tussen de routes laag.
const inStrook = (stroken, z) => { for (const v of stroken) if (z > v[0] && z < v[1]) return true; return false; };   // zonder closure: H wordt ook in de beeldlus gevraagd (kabelbaan)
const vluchtLang = level => I.schansDuur * level.b * 1.3;   // m: verder dan dit komt geen vlucht (steilste tempo)
const vluchtH = u => I.schansLip * (1 - u) + 4 * I.schansTop * u * (1 - u);   // hoogte van de slee in de schansvlucht, als in sim.js
const vluchtstroken = level => (level.splitsingen ?? []).filter(sp => sp.dood).map(sp => [sp.zD - 4, sp.zD + vluchtLang(level) + 4]);
// Gaten in de piste: de sierkloof achter elke schans op de gewone baan (een schans op een route springt over sneeuw) en de
// echte kloven van 2.2 (spec 2.2 §3 en §4). { z0, z1, route, xa, xb, brug, sprong, o }: xa..xb = dwars t.o.v. het midden van
// de eigen piste, brug = lijn waar een brug ligt, sprong = kloof waar je overheen springt (geen brug, geen schans), o = het object,
// echt = een kloof van 2.2 (waar je in kunt vallen): die loopt naast de piste het land in en heeft ijspegels.
const gatenVan = level => {
  const gaten = level.objecten.filter(o => o.soort === 'schans' && !o.route).map(o => ({ z0: o.z, z1: o.z + level.b, route: 0, xa: -KLOOF, xb: KLOOF }));
  for (const o of level.objecten) if (o.soort === 'kloof') {
    const route = o.route || 0, schans = route ? null : gaten.find(k => !k.o && k.z1 > o.z && k.z0 < o.z + o.lang);
    if (schans) { schans.z1 = max(schans.z1, o.z + o.lang); schans.echt = true; }   // schanskloof: één gat met de kloof onder zijn schans
    else gaten.push({ z0: o.z, z1: o.z + o.lang, route, xa: route > 0 ? -BINNEN : -KLOOF, xb: route < 0 ? BINNEN : KLOOF, brug: o.brug, sprong: o.brug === undefined, echt: true, o });
  }
  return gaten.sort((a, b) => a.z0 - b.z0);
};
// Zover vóór een sprongkloof begint de afzet (de streep op de sneeuw en het portaal): wie daar of later springt, haalt de overkant.
export const afzet = (level, o) => 0.6 * (level.b - o.lang);
// Kolommen van het terrein binnen een gat, dwars t.o.v. het midden van de eigen piste (zie kolX in maakTerrein).
const gatKol = route => {
  const uit = KOL.filter(v => v <= KLOOF), bos = route ? BIN.filter(v => v <= BINNEN) : uit.slice(1);
  return route > 0 ? [...bos.slice().reverse().map(v => -v), ...uit] : [...uit.slice().reverse().map(v => -v), ...bos];
};
const KOL = [0, 1.2, 2.4, 3.6, 4.25, 4.6, 4.8, 5.0, 5.2, 5.4, 5.6, 5.85, 6.3, 7.0, 7.8, KLOOF, 9.5, 10.2, 10.9, 11.6, 12.3, 13, 13.7, 14.4, 15.4, 16.6, 18.2, 20.4, 23.4, 27.5, 33, 41, 53, 72];

// Hoogte van het landschap boven de piste. ax = afstand tot de middellijn, kant = -1 links, +1 rechts.
export function maakHoogte(level) {
  const g = landVan(level.g), zd = vormNr(level) * 53.7;   // de vorm van het landschap; een racebaan houdt die van 2.1
  const trap = (h, s) => { const k = floor(h / s), f = h / s - k; return s * (k + glad(0.25, 0.8, f) * 0.8 + f * 0.2); };
  const sneeuwrand = (z, kant) => 0.62 + 0.42 * wolk(z * 0.16 + zd, kant * 9, 2) + 0.2 * kam(z * 0.7, kant * 5 + zd, 2);
  const muur = [
    (z, k) => (k < 0 ? [9.4 + 3 * ruis(z * 0.045 + zd, 3), (5 + 9 * ruis(z * 0.03 + zd, 8)) * glad(0.22, 0.42, ruis(z * 0.014 + zd, 21))]
      : [21 + 6 * ruis(z * 0.03 + zd, 5), 5 + 8 * ruis(z * 0.02 + zd, 12)]),
    (z, k) => (k < 0 ? [20 + 6 * ruis(z * 0.03 + zd, 3), 5 + 6 * ruis(z * 0.03 + zd, 8)] : [999, 0]),
    (z, k) => [9.2 + 3.2 * ruis(z * 0.05 + zd, k * 3) + 1.8 * kam(z * 0.16 + zd, k * 5, 2), k < 0 ? 5 + 9 * ruis(z * 0.03 + zd, 4) : 15 + 12 * ruis(z * 0.03 + zd, 9)],
    (z, k) => [16 + 8 * ruis(z * 0.03 + zd, k * 4), (3 + 8 * ruis(z * 0.025 + zd, k * 7)) * glad(0.35, 0.55, ruis(z * 0.018 + zd, k * 11))],
  ][g];
  const land = (z, ax, k) => {
    const golf = wolk(z * 0.05 + zd, ax * 0.07 * k + 40, 3) - 0.45, ver = max(0, ax - 7);
    if (g === 1 && k > 0) {             // kade en bevroren zee
      if (ax < 17.5) return 0.05 + golf * 0.25;
      return -2.7 * glad(17.5, 18.4, ax) + golf * 0.15;
    }
    if (g === 1) { const plat = glad(8, 9.5, ax) * (1 - glad(17, 20, ax)); return mix(golf * 1.6 + ver * 0.1, 0.35, plat); }
    return golf * (1.1 + ver * 0.12) + ver * [0.07, 0, 0.05, 0.13][g];
  };
  const laag = vluchtstroken(level), LANG = vluchtLang(level), gaten = gatenVan(level).filter(k => k.echt);
  // Naast de piste loopt een kloof als een geul het land in en loopt daar dicht (spec 2.2 §4); naar het bos tussen twee
  // routes toe houdt hij op bij zijn wand.
  const geul = (z, x) => {
    for (const k of gaten) {
      if (z <= k.z0 || z >= k.z1) continue;
      const lx = x - k.route * uitwijk(level, z), rand = min(4, (k.z1 - k.z0) / 2);
      if (lx * k.route < 0) return 0;
      return 1.4 * rand * glad(k.z0, k.z0 + rand, z) * glad(k.z1, k.z1 - rand, z) * (1 - glad(KLOOF - 1.5, KLOOF + GEUL, abs(lx)));
    }
    return 0;
  };
  const H = (z, x) => { const diep = gaten.length ? geul(z, x) : 0; return kaal(z, x) - (diep && buiten(level, z, x) > 0 ? diep : 0); };
  const kaal = (z, x) => {
    // Het landschap begint aan de rand van de dichtstbijzijnde piste: ax is de afstand tot het midden van die piste.
    const bu = buiten(level, z, x), ax = HALF + bu, k = x < 0 ? -1 : 1;
    if (bu <= 0) return 0;
    const sp = splitsingBij(level, z);
    if (sp) {
      const u = uitwijk(level, z);
      // rug van sneeuw en rots tussen de twee routes; onder de vlucht naar de andere route blijft hij laag
      const rug = abs(x) < max(u - HALF, NEUS) ? (0.9 + 1.5 * ruis(z * 0.09 + zd, 7)) * glad(0.3, 2.6, bu) * (inStrook(laag, z) ? 0.35 : 1) : 0;
      // waar een doodlopende route ophoudt: een wand dwars over de piste, erachter een heuvel met bos
      const eind = sp.zD + EIND, l = abs(x - sp.dood * u);
      const wand = sp.dood && z > eind ? (2.6 * glad(0, 3, bu) + 3.4 * glad(9, 17, bu)) * (0.85 + 0.3 * kam(z * 0.2 + zd, x * 0.2, 2)) * (1 - glad(6, 12, l)) * (1 - glad(eind + 16, eind + 36, z)) : 0;
      let h = landschap(z, ax, k) + rug + wand;
      // Onder de vlucht naar de andere route blijft het land ruim onder de slee en de camera: de wand is daar een bult die
      // met de vlucht mee oploopt, en het land erachter komt niet op (bu groeit daar met de afstand tot het eind).
      // Naar de andere route toe blijft het laag (de landingsplek moet te zien zijn); aan de bergkant van de
      // doodlopende piste staat de wand voluit.
      if (sp.dood && z > eind && z < sp.zD + LANG + 12) {
        const q = x * sp.dood - u, deel = (1 - glad(0, 4, q - HALF)) * (1 - glad(sp.zD + LANG - 4, sp.zD + LANG + 12, z));
        if (deel > 0) {
          const bult = min(vluchtH(min((z - sp.zD) / LANG, 0.5)) - 2, 1.8 + 1.3 * glad(-HALF, 1, q));
          const top = max(bult, landschap(z, HALF + min(bu, 3.4), k) + rug);
          if (h > top) h = mix(h, top, deel);
        }
      }
      return h;
    }
    return landschap(z, ax, k);
  };
  const landschap = (z, ax, k) => {
    const rand = sneeuwrand(z, k), t = (ax - HALF) / 1.1;
    let h = t < 1 ? rand * Math.pow(t, 0.7) : 0;
    if (t >= 1) {
      let L = land(z, ax, k);
      const [aw, hw] = muur(z, k);
      if (ax > aw - 1.5) {
        const w = klem((ax - aw) / (g === 2 ? 5.4 : 3)), ruw = kam(z * 0.13 + zd, ax * 0.12, 3);
        const top = hw * (0.8 + 0.4 * ruw);
        L += g === 0 ? top * Math.pow(w, 0.6) : trap(top * Math.pow(w, 0.85) + ruw * 2.2 * w, 3.3);
        L += max(0, ax - aw - 4) * (g === 2 ? 0.28 : 0.2) * min(1, hw / 6);
      }
      const af = glad(1, 2.4, t);
      h = mix(rand * (1 - glad(1, 1.9, t) * 0.55), L, af);
    }
    return h;
  };
  H.muur = muur;
  return H;
}

const BIN = [2.2, 4.25, 4.6, 4.9, 5.4, 6.3, 8];   // binnenkant van een route, tot het midden tussen de routes

export function maakTerrein(level, pad, H) {
  const g = SFEER[level.g], half = KOL.length + BIN.length, nk = 2 * half;
  // Kolommen van links naar rechts: buitenkant en binnenkant van de linker route, dan die van de rechter (u = uitwijk).
  // Buiten een splitsing vallen de binnenkolommen samen op de middellijn; die vlakjes worden niet getekend.
  const kolX = (u, k) => { const j = k < half ? k : nk - 1 - k; return (k < half ? -1 : 1) * (j < KOL.length ? u + KOL[KOL.length - 1 - j] : max(0, u - BIN[j - KOL.length])); };
  const gaten = gatenVan(level), vast = [...gaten.flatMap(k => [k.z0, k.z1]), ...(level.splitsingen ?? []).flatMap(sp => (sp.dood ? [sp.zK, sp.zD + EIND] : [sp.zK]))];
  const Z = [];
  for (let z = -50; z <= level.lengte + 235; z += 1.5) if (!vast.some(v => abs(v - z) < 0.7)) Z.push(z);
  Z.push(...vast);
  Z.sort((a, b) => a - b);
  const nr = Z.length, nv = nr * nk, X = new Float32Array(nv), h = new Float32Array(nv), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), baan = new Float32Array(nv * 4), licht = new Float32Array(nv * 2);
  const p = new THREE.Vector3();
  for (let r = 0; r < nr; r++) {
    const z = Z[r], u = uitwijk(level, z), sp = splitsingBij(level, z), op = sp?.dood && z > sp.zD + EIND ? -sp.dood : 0;   // op: alleen deze route loopt hier nog
    for (let k = 0; k < nk; k++) {
      const i = r * nk + k, x = kolX(u, k), bu = buiten(level, z, x), hoog = H(z, x), route = u > 0 ? op || (k < half ? -1 : 1) : 0, xl = x - route * u;
      X[i] = x; h[i] = hoog + routeHoogte(level, z, x); pad.punt(z, x, hoog, p); p.toArray(pos, i * 3);
      baan[i * 4] = xl; baan[i * 4 + 1] = z; baan[i * 4 + 2] = bu > 0 ? HALF + bu : abs(xl); baan[i * 4 + 3] = route;
    }
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const [zx, zy, zz] = g.zon, hel = zy / hypot(zx, zz), dz = -zz / abs(zx);   // zon staat links: loop de kolommen naar links af
  for (let r = 0; r < nr; r++) for (let k = 0; k < nk; k++) {
    const i = r * nk + k, rij = r * nk, op = (rr, kk) => (klem(rr, 0, nr - 1) * nk + kk) * 3;
    let kl = max(0, k - 1), kr = min(nk - 1, k + 1);   // buren die niet op dezelfde plek liggen
    while (kl > 0 && X[i] - X[rij + kl] < 1e-4) kl--;
    while (kr < nk - 1 && X[rij + kr] - X[i] < 1e-4) kr++;
    const l = op(r, kl), q = op(r, kr), v = op(r + 1, k), t = op(r - 1, k);
    a.set(pos[q] - pos[l], pos[q + 1] - pos[l + 1], pos[q + 2] - pos[l + 2]); b.set(pos[v] - pos[t], pos[v + 1] - pos[t + 1], pos[v + 2] - pos[t + 2]);
    a.cross(b).normalize().toArray(nor, i * 3);
    let zicht = 1, dak = 0;
    for (let kk = k - 1; kk >= 0; kk--) {
      const dx = X[i] - X[rij + kk]; if (dx < 1e-4) continue;
      const rr = klem(round(r + dx * dz), 0, nr - 1), hh = h[rr * nk + kk], lijn = h[i] + dx * hypot(1, dz) * hel;
      zicht = min(zicht, 1 - glad(-0.35, 0.9 + dx * 0.05, hh - lijn)); if (dx > 34) break;
    }
    for (const s of [-3, -2, -1, 1, 2, 3]) { const kk = klem(k + s, 0, nk - 1), dx = abs(X[i] - X[rij + kk]) + 0.3; dak += max(0, (h[rij + kk] - h[i]) / dx); }
    licht[i * 2] = mix(0.06, 1, zicht); licht[i * 2 + 1] = 1 / (1 + dak * 0.32);
  }
  const groep = new THREE.Group(), stuk = 17, mat = materialen().grond;   // korte stukken: minder terrein buiten beeld dat toch getekend wordt
  const f = (d, n, van, tot) => new THREE.BufferAttribute(d.slice(van * nk * n, tot * nk * n), n);
  for (let r0 = 0; r0 < nr - 1; r0 += stuk) {
    const r1 = min(nr - 1, r0 + stuk), idx = [];
    for (let r = r0; r < r1; r++) {
      const mid = (Z[r] + Z[r + 1]) / 2, gat = gaten.find(q => mid > q.z0 && mid < q.z1), gx = gat ? gat.route * uitwijk(level, Z[r]) : 0;
      for (let k = 0; k < nk - 1; k++) {
        const j = r * nk + k;
        if (X[j + 1] - X[j] < 1e-4 && X[j + nk + 1] - X[j + nk] < 1e-4) continue;   // samengevallen kolommen
        if (gat && (X[j] + X[j + 1]) / 2 - gx > gat.xa && (X[j] + X[j + 1]) / 2 - gx < gat.xb) continue;
        const i = (r - r0) * nk + k; idx.push(i, i + 1, i + nk, i + 1, i + nk + 1, i + nk);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', f(pos, 3, r0, r1 + 1)); geo.setAttribute('normal', f(nor, 3, r0, r1 + 1));
    geo.setAttribute('aBaan', f(baan, 4, r0, r1 + 1)); geo.setAttribute('aLicht', f(licht, 2, r0, r1 + 1));
    geo.setIndex(idx); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.userData.z = [Z[r0], Z[r1]];
    groep.add(m);
  }
  // Eén stel wanden per gat, met eigen z-bereik: het beeld tekent alleen de gaten in de buurt.
  for (const k of gaten) for (const m of kloofwand(k, level, pad, H, Z.filter(z => z >= k.z0 && z <= k.z1))) { m.userData.z = [k.z0, k.z1]; groep.add(m); }
  return groep;
}

// Blauwe ijswanden rond één gat, naar beneden toe steeds donkerder, met ijspegels aan de randen en nevel in de diepte.
// rijen = de terreinrijen binnen het gat: de zijwanden volgen de rand van het terrein, ook waar de geul naast de piste daalt.
function kloofwand(k, level, pad, H, rijen) {
  const b = new Bouwer(); b.extra = [];
  const D = [0, 0.25, 0.8, 1.6, 2.8, 4.4, 6.5, 9, 13], p = new THREE.Vector3(), X = gatKol(k.route), { z0, z1 } = k;
  const mid = z => k.route * uitwijk(level, z);
  const wand = (n, plek, licht = 1) => {
    const g = rooster(D.length - 1, n, (u, v) => {
      const [z, x, uitz, uitx] = plek(v), d = D[round(u * (D.length - 1))];
      const duw = d < 0.1 ? 0 : (0.12 + 1.5 * kam(z * 0.3 + x * 0.37, d * 0.16, 2) * min(1, d / 2.5)) * glad(0, 0.14, min(v, 1 - v));
      pad.punt(z + uitz * duw, x + uitx * duw, H(z, x) - d - (d > 0.1 && d < 1 ? 0.1 : 0), p);
      return [p.x, p.y, p.z];
    });
    b.voeg(g);
    const van = b.pos.length / 3 - g.attributes.position.count, nn = n + 1;
    for (let i = 0; i < g.attributes.position.count; i++) {
      const d = D[floor(i / nn)], f = Math.exp(-d * 0.3) * 1.25 * licht;
      b.kl[(van + i) * 3] = f * (licht < 1 ? 0.45 : 0.75); b.kl[(van + i) * 3 + 1] = f * 0.92; b.kl[(van + i) * 3 + 2] = f; b.extra[van + i] = d < 0.5 ? 1 : licht < 1 ? -2 : -1;   // -2 = dof: anders spiegelt de lage zon het ijs beige
    }
  };
  const dwars = z => v => [z, mid(z) + X[round(v * (X.length - 1))], z === z0 ? -1 : 1, 0];
  wand(X.length - 1, dwars(z0)); wand(X.length - 1, dwars(z1));
  for (const kant of [-1, 1]) {        // rechts valt de zon vol op het ijs
    const x = kant < 0 ? k.xa : k.xb;
    wand(rijen.length - 1, v => { const z = rijen[round(v * (rijen.length - 1))]; return [z, mid(z) + x, 0, kant]; }, kant > 0 ? 0.75 : 1);
  }
  const van = b.pos.length / 3, vlak = h => rooster(1, 1, (u, v) => { const z = mix(z0 - 2, z1 + 2, u); pad.punt(z, mid(z) + mix(k.xa - 2, k.xb + 2, v), h, p); return [p.x, p.y, p.z]; });
  b.voeg(vlak(-12.2), { kleur: '#082340' }); for (let i = van; i < b.pos.length / 3; i++) b.extra[i] = -2;   // de bodem dof en donker: glanzend ijs spiegelt de lucht en leest als een grijze gestreepte plaat
  // ijspegels: aan de overkant (die zie je bij het aanrijden) en langs de zijwanden
  const pegel = (z, x, i) => {
    const lang = 0.35 + 1.5 * Math.pow(ruis(i * 3.7 + z0, x * 2.1 + z), 2.2);
    pad.punt(z, x, H(z, x) - 0.12 - lang / 2, p);
    b.voeg(new THREE.ConeGeometry(0.05 + lang * 0.07, lang, 5, 1, true), { pos: [p.x, p.y, p.z], rot: [PI, 0, 0], kleur: '#dff5ff', extra: -1 });
  };
  if (k.echt) {
    for (let x = k.xa + 0.3, i = 0; x < k.xb; x += 0.36 + 0.5 * ruis(i * 1.9, z1), i++) pegel(z1 - 0.1, mid(z1) + x, i);
    for (const kant of [-1, 1]) for (let z = z0 + 0.6, i = 0; z < z1 - 0.4; z += 0.7 + 1.1 * ruis(i * 2.3 + kant, z0), i++) pegel(z, mid(z) + (kant < 0 ? k.xa + 0.1 : k.xb - 0.1), i + 50);
  }
  const ijs = new THREE.Mesh(b.klaar(), materialen().ijsDubbel);
  if (!k.echt) return [ijs];           // de sierkloof achter een schans van 2.1 blijft zoals hij was
  // nevel: drie doorschijnende lagen in de diepte; het ijs zakt erin weg. Naar de wanden toe dunt hij uit (kleur = dichtheid:
  // 0 op de rand, 1 vanaf een paar meter uit de wand), zodat het geen plaat met een scherpe rand is. De bovenste laag ligt
  // boven het punt waar een vallende slee uitkomt (I.valDiepte): die zakt erin weg in plaats van erop te blijven liggen.
  const ring = (a, c, t) => { const in1 = 2 + min(3.5, 0.3 * (c - a - 4)); return t < 0.2 ? a : t > 0.8 ? c : t < 0.5 ? a + in1 : c - in1; };
  const laag = h => rooster(3, 3, (u, v) => { const z = ring(z0 - 2, z1 + 2, u); pad.punt(z, mid(z) + ring(k.xa - 2, k.xb + 2, v), h, p); return [p.x, p.y, p.z]; });
  const n = new Bouwer(); let punt = 0;   // 4 x 4 punten per laag: alleen de binnenste vier zijn dicht
  for (const h of [-4.6, -7.8, -11]) n.voeg(laag(h), { tint: kl => { const i = punt++ % 16; kl.setScalar(i % 4 % 3 && floor(i / 4) % 3 ? 1 : 0); } });
  const nevel = new THREE.Mesh(n.klaar(), materialen().nevel); nevel.renderOrder = 1;
  return [ijs, nevel];
}

// ---------------------------------------------------------------- lucht en bergen
export function maakLucht() {
  const u = { uZenit: { value: new THREE.Color() }, uMidden: { value: new THREE.Color() }, uKim: { value: new THREE.Color() }, uGloedK: { value: new THREE.Color() }, uGloedR: { value: new THREE.Vector3() },
    uWolk: { value: 0 }, uWolkK: { value: new THREE.Color() }, uNacht: { value: 0 }, uTijd: { value: 0 }, uLin: { value: 0 }, uOnder: { value: new THREE.Color() }, uRuis: U.uRuis ?? (materialen(), U.uRuis),
    uSter: { value: 0 }, uMaan: { value: 0 }, uAl: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } };   // sterren, volle maan, de drie kleuren van het noorderlicht
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vR; void main() { vR = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vR; uniform vec3 uZenit, uMidden, uKim, uGloedK, uGloedR, uWolkK, uOnder, uAl[3]; uniform float uWolk, uNacht, uTijd, uLin, uSter, uMaan; uniform sampler2D uRuis;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 gordijn(float az, float y, float s, float basis, float hoog) {
  float t = uTijd;
  float n = texture2D(uRuis, vec2(az * .11 + s * .37 + t * .004, s * .21 + t * .006)).r;
  float n2 = texture2D(uRuis, vec2(az * .32 - t * .009, s * .43)).r;
  float voet = basis + (n - .5) * .34 + sin(az * 2.3 + s * 4. + t * .12) * .05;
  float d = y - voet;
  float straal = .45 + .55 * texture2D(uRuis, vec2(az * 1.9 + s + (n2 - .5) * .5, t * .012 + s)).r;
  float fijn = .7 + .6 * texture2D(uRuis, vec2(az * 6. + s * 3. + t * .02, .5)).a;
  float a = smoothstep(-.012, .035, d) * exp(-max(d, 0.) / (hoog * (.5 + n2))) * straal * fijn * smoothstep(.25, .6, n2 * .5 + n * .6);
  vec3 k = mix(uAl[0], uAl[1], smoothstep(.02, .20, d));
  k = mix(k, uAl[2], smoothstep(.16, .42, d));
  return k * a;
}
void main() {
  vec3 d = normalize(vR); float y = d.y;
  vec3 c = mix(uKim, uMidden, smoothstep(.02, .24, y)); c = mix(c, uZenit, smoothstep(.16, .75, y));
  float g = max(0., dot(d, normalize(uGloedR)));
  c = mix(c, uGloedK, (pow(g, 7.) * .5 + pow(g, 60.) * .5) * (1. - uNacht * .75));
  if (uWolk > 0. && y > .015) {
    vec2 q = d.xz / (y + .16); vec2 w = vec2(uTijd * .002, 0.);
    float n = texture2D(uRuis, q * vec2(.09, .16) + w).r * .62 + texture2D(uRuis, q * vec2(.26, .5) - w).r * .28 + texture2D(uRuis, q * .9).a * .1;
    float n2 = texture2D(uRuis, q * vec2(.09, .16) + w + uGloedR.xz * .012).r * .62 + .19;
    float dek = smoothstep(.52, .74, n) * smoothstep(.015, .14, y) * uWolk;
    c = mix(c, mix(uMidden * .92 + .04, uWolkK, clamp(.55 + (n - n2) * 2.2 + pow(g, 3.) * .4, 0., 1.)), dek * .85);
  }
  if (uNacht > 0. || uSter > 0.) {
    float az = atan(d.x, -d.z);
    vec3 al = gordijn(az, y, 0., .19, .15) + gordijn(az * 1.2 + 1.7, y, 1.3, .33, .20) * .9 + gordijn(az * .8 - 2.1, y, 2.6, .13, .08) * .7;
    vec2 sp = vec2(az * 70., y * 80.), ci = floor(sp), cf = fract(sp) - .5; float hs = h2(ci);
    float st = step(.955, hs) * smoothstep(.22, .0, length(cf - (vec2(h2(ci + 3.), h2(ci + 7.)) - .5) * .5)) * (.55 + .45 * sin(uTijd * (1. + hs * 3.) + hs * 90.));
    c += vec3(.85, .92, 1.) * st * smoothstep(.04, .3, y) * (.5 + 20. * (hs - .955)) * uSter;
    c += al * .95 * uNacht;
  }
  if (uMaan > 0.) {                    // volle maan op de plek van de gloed, met een paar vlekken
    float m = smoothstep(.99895, .9992, dot(d, normalize(uGloedR)));
    c = mix(c, uGloedK * (.8 + .2 * texture2D(uRuis, d.xy * 5.).r), m * uMaan);
  }
  c = mix(uKim, c, smoothstep(-.01, .05, y));
  if (uLin > 0.) { c = mix(c, uOnder, smoothstep(.02, -.12, y)); c = pow(max(c, 0.), vec3(2.2)) * uLin; }
  gl_FragColor = vec4(c, 1.);
}`,
  });
  const bol = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  bol.renderOrder = -10; bol.frustumCulled = false;
  const ruw = k => _k.setHex(parseInt(k.slice(1), 16), THREE.LinearSRGBColorSpace);
  return {
    bol, u,
    zet(s) {
      u.uZenit.value.copy(ruw(s.zenit)); u.uMidden.value.copy(ruw(s.midden)); u.uKim.value.copy(ruw(s.kim)); u.uGloedK.value.copy(ruw(s.gloed)); u.uGloedR.value.set(...s.gloedPlek);
      u.uWolk.value = s.wolk; u.uWolkK.value.copy(ruw(s.wolkK)); u.uNacht.value = s.nacht ?? 0; u.uOnder.value.copy(ruw(s.grondK));
      u.uSter.value = s.ster ?? 0; u.uMaan.value = s.maan ?? 0;
      (s.licht3 ?? [[0.16, 1, 0.52], [0.10, 0.72, 0.86], [0.58, 0.28, 0.86]]).forEach((k, i) => u.uAl.value[i].set(...k));
    },
  };
}

// Verre bergketens als echte reliëfstroken, in de luchtkleur vervaagd.
export function maakBergen(gebied) {
  const s = SFEER[gebied], land = landVan(gebied), ruw = k => new THREE.Color().setHex(parseInt(k.slice(1), 16), THREE.LinearSRGBColorSpace);
  const pos = [], waas = [], idx = [], zd = gebied * 31.7 + 5, [waasVer, waasBij] = s.bergWaas ?? [0.62, 0.36];
  const laag = (R, diep, hoog, w, f, na, nr) => {
    const b0 = pos.length / 3;
    for (let r = 0; r <= nr; r++) for (let a = 0; a <= na; a++) {
      const t = r / nr, az = mix(-1.8, 1.8, a / na), q = az * f;
      const dal = land === 2 ? 0.35 + 0.65 * glad(0.03, 0.4, abs(az)) : 0.6 + 0.4 * glad(0, 0.5, abs(az + 0.08));
      const top = (0.22 + 0.62 * kam(q + zd, 1.5 + zd, 2) + 0.4 * kam(q * 2.7 + zd, 4.5, 4)) * dal;
      const lok = kam(q * 2.1 + zd, t * 1.5 + zd, 4);
      const h = hoog * top * (Math.pow(t, 1.25) * 0.8 + lok * 0.42 * sin(min(1, t * 1.1) * PI * 0.62)) - 34 * (1 - t);
      const rr = R + diep * t * (1 + 0.25 * (lok - 0.5));
      pos.push(sin(az) * rr, h - 8, -cos(az) * rr); waas.push(w);
    }
    for (let r = 0; r < nr; r++) for (let a = 0; a < na; a++) { const i = b0 + r * (na + 1) + a, n = na + 1; idx.push(i, i + 1, i + n, i + 1, i + n + 1, i + n); }
  };
  laag(420, 60, [150, 105, 165, 92][land], waasVer, 4.6, 150, 11);
  laag(300, 70, [76, 48, 84, 40][land], waasBij, 6.2, 150, 11);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aWaas', new THREE.Float32BufferAttribute(waas, 1));
  g.setIndex(idx); g.computeVertexNormals();
  materialen();
  const m = new THREE.ShaderMaterial({
    fog: false, toneMapped: false,
    uniforms: { uRuis: U.uRuis, uZon: { value: new THREE.Vector3(...s.zon).normalize() }, uL: { value: ruw(s.bergZon) }, uD: { value: ruw(s.bergSchaduw) }, uR: { value: ruw(s.bergRots) }, uKim: { value: ruw(s.kim) } },
    vertexShader: 'attribute float aWaas; varying float vW, vH; varying vec3 vN, vP; void main() { vW = aWaas; vN = normal; vP = position; vH = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
varying float vW, vH; varying vec3 vN, vP; uniform vec3 uZon, uL, uD, uR, uKim; uniform sampler2D uRuis;
void main() {
  float az = atan(vP.x, -vP.z) * 60.;
  vec4 a = texture2D(uRuis, vec2(az * .13 + vH * .005, vH * .008)), b = texture2D(uRuis, vec2(az * .3 - vH * .01, vH * .02));
  vec3 n = normalize(vN + (vec3(a.r, b.r, a.a) - .5) * .9);
  float l = smoothstep(-.12, .62, dot(n, uZon));
  float rots = smoothstep(.30, .60, 1. - n.y + (a.g - .5) * .34);
  vec3 c = mix(uD, uL, l); c = mix(c, uR * (.55 + .75 * l), rots * .8);
  c = mix(c, uKim, clamp(vW + (1. - smoothstep(-30., 34., vH)) , 0., 1.));
  gl_FragColor = vec4(c, 1.);
}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -9;
  return o;
}

// ---------------------------------------------------------------- sjablonen (één keer gemaakt, daarna gedeeld)
const SJ = new Map();
export const sjabloon = (naam, maker) => { if (!SJ.has(naam)) SJ.set(naam, maker()); return SJ.get(naam); };
const VAST = -0.01;                   // metaal < 0: deze delen krijgen nooit de kleur van het exemplaar
const M = { staal: { cel: 'metaal', ruw: 0.35, metaal: 0.9 }, donker: { kleur: '#2a303b', cel: 'metaal', ruw: 0.5, metaal: 0.7 }, hout: { cel: 'hout', ruw: 0.85 }, sneeuw: { kleur: '#f2f7fc', ruw: 0.95, metaal: VAST } };
const kussen = (b, h, d, zaad = 1) => rooster(max(b, d) > 2.4 ? 5 : 3, max(b, d) > 2.4 ? 14 : max(b, d) > 0.7 ? 12 : 8, (u, v) => {   // bolle sneeuwkap
  const a = v * 2 * PI, r = Math.pow(sin(u * PI / 2), 0.6), n = 0.88 + 0.24 * ruis(cos(a) * 2 + zaad, sin(a) * 2 + zaad), m = 0.45;
  return [sign(cos(a)) * Math.pow(abs(cos(a)), m) * b / 2 * r * n, cos(u * PI / 2) * h * (0.8 + 0.4 * ruis(cos(a) * r * 2 + zaad, sin(a) * r * 2)) - 0.02, sign(sin(a)) * Math.pow(abs(sin(a)), m) * d / 2 * r * n];
}, { dicht: true });

const boomGeo = soort => sjabloon('boom' + soort, () => {
  // soort 3: zuinige spar voor het dichte bos tussen twee routes
  const [lagen, hoog, breed, zaad] = [[8, 6.6, 1.75, 1], [7, 5.0, 1.7, 5], [9, 8.4, 1.7, 9], [5, 6.2, 1.8, 13]][soort];
  const pos = [], uv = [], kl = [], idx = [], rnd = toeval(zaad * 99), seg = soort === 3 ? 6 : 9;
  const punt = (x, y, z, u, v, f) => { pos.push(x, y, z); uv.push(u, v); kl.push(f, f, f); return pos.length / 3 - 1; };
  for (let l = 0; l < lagen; l++) {
    const t = l / (lagen - 1), r = breed * Math.pow(1 - t * 0.93, 0.85) * (0.9 + rnd() * 0.22), y = 0.75 + (hoog - 1.5) * Math.pow(t, 0.92), val = 0.5 + r * 0.52, draai = rnd() * 7, u0 = rnd();
    const rijen = [[0.03, val * 0.62, 1, 0.55], [0.55, val * 0.12, 0.55, 0.85], [1, -val * 0.42, 0.02, 1.05]];
    const b0 = pos.length / 3;
    for (const [rr, dy, v, f] of rijen) for (let i = 0; i <= seg; i++) {
      const a = (i % seg) / seg * 2 * PI + draai, w = rr > 0.9 ? 1 + 0.2 * sin(i * 2.4 + l) * (i % seg ? 1 : 0.6) : 1;
      punt(cos(a) * r * rr * w, y + dy + (rr > 0.9 ? sin((i % seg) * 1.9 + l) * 0.07 : 0), sin(a) * r * rr * w, u0 + i / seg * (r > 1 ? 2 : 1), v, f * (0.72 + t * 0.34));
    }
    for (let k = 0; k < 2; k++) for (let i = 0; i < seg; i++) { const a = b0 + k * (seg + 1) + i, n = seg + 1; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  }
  const s0 = pos.length / 3;
  for (const [y, r] of [[-0.6, 0.17], [1.2, 0.12]]) for (let i = 0; i <= 5; i++) punt(cos(i / 5 * 2 * PI) * r, y, sin(i / 5 * 2 * PI) * r, 0.31, 0.985, 0.8);
  for (let i = 0; i < 5; i++) { const a = s0 + i; idx.push(a, a + 6, a + 1, a + 1, a + 6, a + 7); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(kl, 3));
  g.setIndex(idx);
  const N = new Float32Array(pos.length);   // zachte bolnormalen: één geheel in plaats van losse vlakken
  for (let i = 0; i < pos.length; i += 3) { _n.set(pos[i], 0.55 + (pos[i + 1] / hoog) * 0.5, pos[i + 2]).normalize().toArray(N, i); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
});
const rotsGeo = soort => sjabloon('rots' + soort, () => {
  const p = new THREE.Vector3(), z = soort * 7.3;
  return rooster(10, 16, (u, v) => {
    const a = v * 2 * PI, e = (u - 0.5) * PI; p.set(cos(a) * cos(e), sin(e), sin(a) * cos(e));
    const n = 0.62 + 0.55 * wolk(p.x * 1.6 + z + p.y, p.z * 1.6 + z - p.y, 3), laag = p.y * n * 3.2 + ruis(p.x * 2 + z, p.z * 2) * 0.7, l = (floor(laag) + glad(0.1, 0.55, laag - floor(laag))) / 3.2;
    const m = n * (1 + 0.2 * kam(p.x * 2 + z, p.z * 2 + p.y * 3, 2)) * (1 + 0.1 * glad(0.3, 0.6, abs(sin(a * 2.5 + z))));
    return [p.x * m, mix(p.y * m, l, 0.7) * (soort === 1 ? 1.5 : 1.05), p.z * m];
  }, { dicht: true });
});

// Schans: houten bak met sneeuwbaan, 5 m aanloop tot 1,2 m hoog; w = halve breedte. Oorsprong = de lip op pistehoogte.
// Breed: over de hele piste, met de saltopijl. Smal (één lijn): oranje pijlen de helling op.
function schansGeo(w) {
  const b = new Bouwer(), L = I.schansAanloop, top = I.schansLip, rand = x => (abs(x) > w - 0.01 ? -0.03 : 0.012);
  if (w > 2) b.voeg(rooster(10, 12, (u, v) => { const x = mix(-w, w, v); return [x, top * u + rand(x), L * (1 - u)]; }, { om: true }), { cel: 'schans', ruw: 0.7, gloei: 0.05 });
  else b.voeg(rooster(6, 10, (v, u) => { const x = mix(-w, w, v); return [x, top * u + rand(x), L * (1 - u)]; }), { cel: 'chevron', ruw: 0.6, gloei: 0.3 });
  b.voeg(rooster(1, 1, (u, v) => [mix(-w, w, v), mix(-0.4, top, u), -0.02]), { cel: 'hout', ruw: 0.85 }); b.voeg(rooster(1, 1, (u, v) => [mix(w, -w, v), mix(-0.4, top, u), 0]), { cel: 'hout', ruw: 0.85 });
  b.voeg(staaf(0.09, 0.09, 2 * w + 0.3, 10), { pos: [0, top - 0.05, 0], rot: [0, 0, PI / 2], cel: 'hout', ruw: 0.8 });
  for (const k of [-1, 1]) {
    for (let i = 0; i < 5; i++) { const z = 0.1 + i * 0.95, h = top * (1 - z / L); b.voeg(blok(0.16, h + 0.75, 0.16, 0.03, 1), { pos: [k * (w + 0.1), (h - 0.15) / 2, z], cel: 'hout', ruw: 0.85 }); }
    b.voeg(blok(0.1, 0.3, hypot(L, top) - 0.1, 0.03, 1), { pos: [k * (w + 0.16), top / 2 + 0.05, L / 2], rot: [Math.atan2(top, L), 0, 0], kleur: '#f2640f', ruw: 0.55, gloei: 0.12 });
    for (let i = 0; i < 4; i++) { const u = 0.14 + i * 0.24; b.voeg(kussen(0.8, 0.2 + 0.1 * (i % 2), 1.25, i + 3 * k + 9), { pos: [k * (w + 0.35), top * u - 0.05, L * (1 - u)], ...M.sneeuw }); }
    const paal = w > 2 ? 3 : 1.5;        // smal: laag, want daar zwenkt de camera in de vlucht overheen
    b.voeg(staaf(0.045, 0.04, paal, 8), { pos: [k * (w + 0.3), 0.4 + paal / 2, 0.1], ...M.staal }); b.voeg(new THREE.SphereGeometry(0.08, 10, 8), { pos: [k * (w + 0.3), 0.42 + paal, 0.1], kleur: '#ff7a1a', ruw: 0.4 });
    b.voeg(staaf(0.045, 0.04, 2, 8), { pos: [k * (w + 0.3), 1, L], ...M.staal });
  }
  for (let i = 0; i < 9; i++) b.voeg(staaf(0.035 + 0.02 * (i % 3), 0.002, 0.3 + 0.18 * ((i * 7) % 4), 6), { pos: [(-4 + i) * w / 4.5, top - 0.3 - 0.09 * ((i * 7) % 4), -0.06], rot: [PI, 0, 0], cel: 'ijs', ruw: 0.1, gloei: 0.1 });
  return b.klaar();
}
const G = {
  // Slagboom: aan de linkerkant scharniert hij in een kast met tegengewicht.
  balk: () => {
    const b = new Bouwer();
    for (let i = 0; i < 3; i++) b.voeg(blok(3.12, 0.34, 0.12, 0.03, 1), { pos: [-3.12 + i * 3.12, 0.52, 0], cel: 'chevron', ruw: 0.45, gloei: 0.1 });
    b.voeg(staaf(0.035, 0.035, 9.3, 8), { pos: [0, 0.22, 0], rot: [0, 0, PI / 2], ...M.staal });
    for (const x of [-3.1, -1.55, 0, 1.55, 3.1]) b.voeg(blok(0.05, 0.36, 0.04, 0.01, 1), { pos: [x, 0.36, 0.02], ...M.staal });
    b.voeg(kussen(3, 0.07, 0.17, 3), { pos: [-2.6, 0.69, 0], ...M.sneeuw }); b.voeg(kussen(2.2, 0.06, 0.16, 5), { pos: [2.4, 0.69, 0], ...M.sneeuw });
    return b.klaar();
  },
  balkpaal: () => {
    const b = new Bouwer();
    for (const k of [-1, 1]) {
      const x = k * 4.82;
      b.voeg(blok(0.5, 0.3, 0.6, 0.06), { pos: [x, 0.05, 0], kleur: '#59616e', ruw: 0.9 });
      b.voeg(blok(0.3, 1.5, 0.3, 0.05), { pos: [x, 0.75, 0], kleur: '#f26411', cel: 'metaal', ruw: 0.45, metaal: 0.15 });
      for (const y of [0.95, 1.25]) b.voeg(blok(0.32, 0.12, 0.32, 0.03, 1), { pos: [x, y, 0], kleur: '#fff', ruw: 0.5 });
      b.voeg(kussen(0.42, 0.14, 0.42, 2 + k), { pos: [x, 1.49, 0], ...M.sneeuw });
      b.voeg(new THREE.SphereGeometry(0.09, 12, 8), { pos: [x, 1.18, 0.17], kleur: '#ff9430', gloei: 2.6, ruw: 0.3 });
      b.voeg(staaf(0.06, 0.06, 0.46, 10), { pos: [x, 0.52, 0], rot: [PI / 2, 0, 0], ...M.staal });
    }
    b.voeg(blok(0.55, 0.42, 0.4, 0.05), { pos: [-5.35, 0.55, 0], ...M.donker });
    return b.klaar();
  },
  // Drie gebroken brokken ijs met sneeuwkap; samen precies de breedte van een dichte lijn.
  ijsblok: () => {
    const b = new Bouwer(); b.extra = [];
    const brok = (w, h, d, zaad, pos, rot) => {
      const g = new THREE.BoxGeometry(w, h, d, 5, 4, 5), P = g.attributes.position;
      const vlakken = Array.from({ length: 6 }, (_, i) => { const r = toeval(zaad * 31 + i); return [new THREE.Vector3(r() - 0.5, (r() - 0.35) * 0.9, r() - 0.5).normalize(), 0.70 + r() * 0.16]; });
      for (let i = 0; i < P.count; i++) {         // hoeken schuin afslaan
        _p.set(P.getX(i) / w * 2, P.getY(i) / h * 2, P.getZ(i) / d * 2);
        for (const [n, a] of vlakken) { const o = _p.dot(n) - a * 1.42; if (o > 0) _p.addScaledVector(n, -o); }
        P.setXYZ(i, _p.x * w / 2, _p.y * h / 2, _p.z * d / 2);
      }
      const s = g.toNonIndexed(); s.computeVertexNormals();
      b.voeg(s, { pos, rot });
      b.voeg(kussen(w * 0.86, 0.2, d * 0.86, zaad), { pos: [pos[0], pos[1] + h / 2 - 0.05, pos[2]], rot, extra: 1 });
    };
    brok(1.5, 1.12, 1.25, 3, [-0.18, 0.5, 0], [0.02, 0.2, 0.03]);
    brok(0.8, 0.78, 0.9, 8, [0.62, 0.34, 0.3], [0, -0.5, -0.08]);
    brok(0.55, 0.45, 0.6, 12, [-0.78, 0.18, 0.55], [0, 0.7, 0.06]);
    b.voeg(kussen(2.5, 0.2, 2.1, 4), { pos: [0, -0.02, 0.05], extra: 1 });
    return b.klaar();
  },
  // IJswagen: laadbak met ijsblokken achter een hoog zwart-geel hek, zwaailamp en schoorsteentje.
  wagen: () => {
    const b = new Bouwer();
    b.voeg(blok(1.94, 0.2, 1.5, 0.05), { pos: [0, 0.5, 0], ...M.donker });
    b.voeg(blok(2.0, 0.12, 0.14, 0.03, 1), { pos: [0, 0.42, 0.78], kleur: '#ffc40c', ruw: 0.5 });
    for (const x of [-0.92, 0.92]) for (const z of [0.7, -0.7]) b.voeg(blok(0.1, 2.0, 0.1, 0.03, 1), { pos: [x, 1.5, z], ...M.donker });
    for (const z of [0.72, -0.72]) {
      b.voeg(blok(1.84, 0.78, 0.07, 0.02, 1), { pos: [0, 0.98, z], cel: 'gevaar', ruw: 0.5, gloei: 0.12 });
      b.voeg(blok(1.84, 0.5, 0.07, 0.02, 1), { pos: [0, 2.2, z], cel: 'gevaar', ruw: 0.5, gloei: 0.12, uv: [1, 0.65] });
      for (let i = 0; i < 6; i++) b.voeg(staaf(0.022, 0.022, 0.62, 6), { pos: [-0.75 + i * 0.3, 1.66, z], ...M.staal });
    }
    for (const x of [-0.92, 0.92]) b.voeg(blok(0.07, 0.6, 1.3, 0.02, 1), { pos: [x, 0.95, 0], cel: 'gevaar', ruw: 0.5 });
    const ys = { cel: 'ijs', ruw: 0.12, gloei: 0.14 };
    b.voeg(blok(0.8, 0.75, 0.9, 0.08), { pos: [-0.42, 1.0, 0.05], rot: [0, 0.1, 0], ...ys }); b.voeg(blok(0.75, 0.6, 0.85, 0.08), { pos: [0.42, 0.92, 0], rot: [0, -0.15, 0], ...ys }); b.voeg(blok(0.7, 0.6, 0.7, 0.08), { pos: [0.05, 1.62, 0], rot: [0, 0.5, 0], ...ys });
    b.voeg(blok(2.02, 0.1, 1.6, 0.04, 1), { pos: [0, 2.52, 0], kleur: '#ffc40c', ruw: 0.5 }); b.voeg(kussen(1.9, 0.16, 1.5, 6), { pos: [0, 2.56, 0], ...M.sneeuw });
    b.voeg(staaf(0.15, 0.17, 0.12, 14), { pos: [0.45, 2.68, 0.3], ...M.donker }); b.voeg(new THREE.SphereGeometry(0.15, 16, 8, 0, PI * 2, 0, PI / 2), { pos: [0.45, 2.74, 0.3], schaal: [1, 1.3, 1], kleur: '#ff8a10', gloei: 2.4, ruw: 0.2 });
    b.voeg(staaf(0.07, 0.09, 0.6, 12), { pos: [-0.6, 2.8, -0.2], ...M.donker }); b.voeg(staaf(0.12, 0.12, 0.08, 12), { pos: [-0.6, 3.1, -0.2], ...M.staal });
    return b.klaar();
  },
  wiel: () => {                       // draait om de z-as
    const b = new Bouwer(), r = 0.3;
    b.voeg(new THREE.TorusGeometry(r - 0.05, 0.055, 6, 16), { ...M.staal }); b.voeg(staaf(r - 0.03, r - 0.03, 0.05, 22), { rot: [PI / 2, 0, 0], kleur: '#c8321c', cel: 'metaal', ruw: 0.5, metaal: 0.2 });
    for (let i = 0; i < 5; i++) b.voeg(doos(0.05, 0.4, 0.09), { rot: [0, 0, i * PI / 5], kleur: '#ffd23c', ruw: 0.5 });
    b.voeg(staaf(0.06, 0.06, 0.16, 10), { rot: [PI / 2, 0, 0], ...M.staal });
    return b.klaar();
  },
  rails: () => {
    const b = new Bouwer();
    for (let i = 0; i < 17; i++) b.voeg(doos(0.26, 0.06, 1.75), { pos: [-4.8 + i * 0.6, 0.012, 0], kleur: '#8a7a6c', cel: 'hout', ruw: 0.9, uv: [0.3, 0.24] });
    for (const z of [-0.6, 0.6]) b.voeg(blok(10.2, 0.08, 0.09, 0.02, 1), { pos: [0, 0.065, z], ...M.staal, kleur: '#aab4c2' });
    for (const k of [-1, 1]) { b.voeg(blok(0.3, 0.6, 1.9, 0.06), { pos: [k * 5.2, 0.3, 0], cel: 'gevaar', ruw: 0.6 }); b.voeg(kussen(0.45, 0.14, 1.9, 7), { pos: [k * 5.2, 0.58, 0], ...M.sneeuw }); }
    return b.klaar();
  },
  // Schans: houten bak met sneeuwbaan, oranje pijlen, 5 m aanloop tot 1,2 m hoog. Oorsprong = de lip op pistehoogte.
  turbo: () => {                      // lichtgevende versnellingsstrook, drie pijlpunten vooruit
    const b = new Bouwer();
    b.voeg(blok(2.6, 0.06, 6.4, 0.02, 1), { pos: [0, 0, 0], kleur: '#101c3c', ruw: 0.35, metaal: 0.3 });
    for (const k of [-1, 1]) b.voeg(blok(0.14, 0.16, 6.5, 0.04, 1), { pos: [k * 1.34, 0.04, 0], kleur: '#ffc814', ruw: 0.4, gloei: 0.8 });
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) b.voeg(blok(1.28, 0.05, 0.46, 0.015, 1), { pos: [k * 0.47, 0.045, 2.2 - i * 1.5], rot: [0, k * -0.7, 0], kleur: '#ffd21a', ruw: 0.4, gloei: 1 });
    return b.klaar();
  },
  schans: () => schansGeo(4.5), schansSmal: () => schansGeo(I.smal),
  // Losse munt: kijkt naar de speler en draait om zijn as (view3d).
  munt: () => {
    const b = new Bouwer(), goud = { kleur: '#ffbe1a', cel: 'metaal', ruw: 0.3, metaal: 0.8, gloei: 0.5 };
    b.voeg(staaf(0.44, 0.44, 0.08, 20), { rot: [PI / 2, 0, 0], ...goud });
    b.voeg(new THREE.TorusGeometry(0.44, 0.07, 6, 20), { ...goud, kleur: '#ffd95a', gloei: 0.7 });
    b.voeg(staaf(0.27, 0.27, 0.13, 16), { rot: [PI / 2, 0, 0], ...goud, kleur: '#fff0a0', gloei: 0.9 });
    return b.klaar();
  },
  bordKeuze: () => keuzebord('splits', false), bordKeuzeR: () => keuzebord('splitsDood', false), bordKeuzeL: () => keuzebord('splitsDood', true),
  // Portaal voor de wegwijzers: ruim boven de camera.
  portaal: () => {
    const b = new Bouwer(), h = 5.7;
    for (const k of [-1, 1]) {
      b.voeg(buis([[k * 5.5, -0.4, 0], [k * 5.45, 3, 0], [k * 5.2, 5, 0], [k * 4.2, h, 0]], 0.09, 14, 8), { kleur: '#24406f', cel: 'metaal', ruw: 0.4, metaal: 0.5 });
      b.voeg(blok(0.6, 0.4, 0.6, 0.08), { pos: [k * 5.5, 0.1, 0], kleur: '#707a88', ruw: 0.9 }); b.voeg(kussen(0.8, 0.22, 0.8, 5), { pos: [k * 5.5, 0.28, 0], ...M.sneeuw });
    }
    for (const y of [h, h - 0.42]) b.voeg(staaf(0.06, 0.06, 8.7, 8), { pos: [0, y, 0], rot: [0, 0, PI / 2], kleur: '#24406f', cel: 'metaal', ruw: 0.4, metaal: 0.5 });
    for (let i = 0; i < 10; i++) balkTussen(b, [-4.2 + i * 0.84, i % 2 ? h : h - 0.42, 0], [-3.36 + i * 0.84, i % 2 ? h - 0.42 : h, 0], 0.045, { kleur: '#3a5a90', ruw: 0.5, metaal: 0.4 });
    b.voeg(kussen(7.8, 0.12, 0.24, 3), { pos: [0, h + 0.05, 0], ...M.sneeuw });
    return b.klaar();
  },
  bordPijl: () => bordGeo('pijl', 1.75, 0.42), bordKruis: () => bordGeo('kruis', 1.05, 0.05),
  paal: () => { const b = new Bouwer(); b.voeg(staaf(0.045, 0.035, 1.6, 6), { pos: [0, 0.5, 0], kleur: '#f7f9fc', ruw: 0.5 }); for (const y of [0.75, 1.08]) b.voeg(staaf(0.052, 0.05, 0.17, 6), { pos: [0, y, 0], kleur: '#f2560c', ruw: 0.5, gloei: 0.15 }); b.voeg(kussen(0.13, 0.06, 0.13), { pos: [0, 1.3, 0], ...M.sneeuw }); return b.klaar(); },
  // --- kloven (2.2): brug van planken, één lijn breed (de slee is veilig tot I.smal naast het midden: de planken zijn niet breder)
  brugdeel: () => {                   // 2 m brug: vier planken op twee liggers, aan elke kant een leuningpaal met oranje kop en twee touwen
    const b = new Bouwer(), w = I.smal + 0.05;
    for (let i = 0; i < 4; i++) b.voeg(doos(2 * w, 0.1, 0.45), { pos: [0, -0.06, -0.75 + i * 0.5], rot: [0, 0.025 * sin(i * 2.4), 0], cel: 'hout', ruw: 0.85, uv: [0.5, 0.24], kleur: i % 2 ? '#fff0dc' : '#ffffff' });
    for (const k of [-1, 1]) {
      b.voeg(doos(0.2, 0.24, 2), { pos: [k * (w - 0.35), -0.2, 0], cel: 'hout', kleur: '#b08a66', ruw: 0.9, uv: [0.3, 0.24] });
      b.voeg(doos(0.14, 1.25, 0.14), { pos: [k * (w + 0.07), 0.45, 0], cel: 'hout', ruw: 0.85, uv: [0.1, 0.24] });
      b.voeg(doos(0.2, 0.2, 0.2), { pos: [k * (w + 0.07), 1.12, 0], kleur: '#ff7a1a', ruw: 0.5, gloei: 0.6 });
      for (const y of [0.52, 0.92]) b.voeg(doos(0.06, 0.06, 2), { pos: [k * (w + 0.07), y, 0], kleur: '#e8d2a4', ruw: 0.9 });
    }
    return b.klaar();
  },
  brugschoor: () => {                 // schoren de diepte in, naar beneden toe donkerder
    const b = new Bouwer(), o = { cel: 'hout', kleur: '#b08a66', ruw: 0.9, tint: (k, p) => k.multiplyScalar(Math.exp(p.y * 0.2)) };
    for (const k of [-1, 1]) balkTussen(b, [k * 0.95, -0.25, 0], [k * 2.3, -13, 0], 0.24, o);
    balkTussen(b, [-1.25, -3, 0], [1.6, -6.5, 0], 0.16, o); balkTussen(b, [1.25, -3, 0], [-1.6, -6.5, 0], 0.16, o);
    return b.klaar();
  },
  brugkop: () => {                    // twee hoge palen waar de brug begint of ophoudt: van ver te zien
    const b = new Bouwer(), x = I.smal + 0.2;
    for (const k of [-1, 1]) {
      b.voeg(blok(0.22, 2.7, 0.22, 0.04, 1), { pos: [k * x, 1.05, 0], cel: 'hout', ruw: 0.85 });
      for (const y of [1.2, 1.75]) b.voeg(doos(0.27, 0.22, 0.27), { pos: [k * x, y, 0], kleur: y > 1.5 ? '#ffffff' : '#ff7a1a', ruw: 0.5, gloei: 0.4 });
      b.voeg(new THREE.SphereGeometry(0.17, 10, 8), { pos: [k * x, 2.52, 0], kleur: '#ff9430', gloei: 2.6, ruw: 0.3 });
      b.voeg(kussen(0.5, 0.16, 0.5, 3 + k), { pos: [k * x, 0.02, 0], ...M.sneeuw });
    }
    return b.klaar();
  },
  // Schrikhek naast de piste op de rand van een kloof.
  kloofbaken: () => {
    const b = new Bouwer();
    b.voeg(blok(1.7, 0.55, 0.1, 0.03, 1), { pos: [0, 0.95, 0], cel: 'gevaar', ruw: 0.5, gloei: 0.25 });
    for (const x of [-0.6, 0.6]) b.voeg(doos(0.09, 1.3, 0.09), { pos: [x, 0.5, -0.06], ...M.donker });
    b.voeg(kussen(1.6, 0.1, 0.2, 4), { pos: [0, 1.22, 0], ...M.sneeuw });
    return b.klaar();
  },
  // Bord boven een sprongkloof: het teken van de springknop (pijl omhoog met streep), wit op oranje.
  bordSpring: () => {
    const b = new Bouwer(), maat = 1.75, h = maat * 1.02, vorm2 = p => new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(q[0] * maat, q[1] * maat))));
    b.voeg(blok(maat, h, 0.1, 0.05, 1), { pos: [0, -0.35 - h / 2, 0], kleur: '#f2640f', ruw: 0.45, gloei: 0.42 });
    b.voeg(blok(maat + 0.16, h + 0.16, 0.06, 0.05, 1), { pos: [0, -0.35 - h / 2, -0.04], kleur: '#fff6ea', ruw: 0.5, gloei: 0.3 });
    for (const p of [[[0, 0.4], [-0.36, 0.04], [-0.14, 0.04], [-0.14, -0.2], [0.14, -0.2], [0.14, 0.04], [0.36, 0.04]], [[-0.3, -0.38], [0.3, -0.38], [0.3, -0.28], [-0.3, -0.28]]])
      b.voeg(vorm2(p), { pos: [0, -0.35 - h / 2, 0.056], kleur: '#ffffff', ruw: 0.5, gloei: 0.9 });
    for (const x of [-maat * 0.32, maat * 0.32]) b.voeg(staaf(0.025, 0.025, 0.5, 6), { pos: [x, -0.15, 0], ...M.staal });
    b.voeg(kussen(maat * 0.95, 0.09, 0.2, 2), { pos: [0, -0.37, 0], ...M.sneeuw });
    return b.klaar();
  },
  vlag: () => { const g = rooster(4, 10, (u, v) => [v * 1.15, (u - 0.5) * 0.7 * (1 - v * 0.25), 0]); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; },
  finish: () => {
    const b = new Bouwer(), r = 5.9;
    const boog = (R, dik, o) => b.voeg(buis(Array.from({ length: 13 }, (_, i) => { const a = PI * i / 12; return [cos(a) * R, sin(a) * 6.4 + (i === 0 || i === 12 ? -0.5 : 0), 0]; }), dik, 70, 12), o);
    boog(r, 0.42, { kleur: '#f2640f', ruw: 0.35, tint: (k, p) => { const a = Math.atan2(p.y, p.x) / PI * 14; if (floor(a) % 2) k.set('#f8fbff'); } });
    for (const k of [-1, 1]) { b.voeg(blok(1.7, 0.9, 1.7, 0.2), { pos: [k * r, 0.2, 0], kleur: '#16306e', ruw: 0.5 }); b.voeg(kussen(2, 0.35, 2, 4), { pos: [k * r, 0.6, 0], ...M.sneeuw }); }
    b.voeg(rooster(4, 24, (u, v) => { const x = mix(-4.5, 4.5, v); return [x, 4.15 + u * 1.15 + 0.12 * cos(x * 0.35), 0.35 + 0.06 * sin(x * 3)]; }, { om: true }), { cel: 'finish', ruw: 0.7, gloei: 0.25 });
    b.voeg(rooster(4, 24, (u, v) => { const x = mix(4.5, -4.5, v); return [x, 4.15 + u * 1.15 + 0.12 * cos(x * 0.35), 0.32 + 0.06 * sin(x * 3)]; }, { om: true }), { cel: 'finish', ruw: 0.7 });
    for (const x of [-4.5, 4.5]) b.voeg(staaf(0.05, 0.05, 1.5, 8), { pos: [x, 4.7, 0.34], ...M.staal });
    return b.klaar();
  },
  sneeuwpop: () => {
    const b = new Bouwer(), bol = (r, y, z) => { const g = new THREE.SphereGeometry(r, 12, 7), P = g.attributes.position; for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i); const n = 1 + 0.07 * (ruis(_p.x * 5 + y, _p.z * 5 + _p.y * 5) - 0.5); P.setXYZ(i, _p.x * n, _p.y * 0.93 * n, _p.z * n); } b.voeg(g, { pos: [0, y, z], ...M.sneeuw }); };
    bol(0.48, 0.4, 0); bol(0.35, 1.03, 0); bol(0.25, 1.5, 0);
    b.voeg(staaf(0.05, 0.004, 0.3, 8), { pos: [0, 1.49, 0.36], rot: [PI / 2, 0, 0], kleur: '#ff7a1a', metaal: VAST });
    for (const x of [-0.09, 0.09]) b.voeg(new THREE.SphereGeometry(0.032, 5, 4), { pos: [x, 1.57, 0.225], kleur: '#14161c', ruw: 0.3, metaal: VAST });
    for (const y of [0.95, 1.1]) b.voeg(new THREE.SphereGeometry(0.032, 5, 4), { pos: [0, y, 0.345], kleur: '#14161c', ruw: 0.3, metaal: VAST });
    b.voeg(new THREE.TorusGeometry(0.22, 0.065, 5, 12), { pos: [0, 1.29, 0], rot: [PI / 2, 0, 0], kleur: '#e8f0ff', cel: 'stof', ruw: 0.95 }); b.voeg(blok(0.13, 0.4, 0.06, 0.02, 1), { pos: [0.14, 1.1, 0.27], rot: [-0.25, 0, 0.12], cel: 'stof', ruw: 0.95 });
    b.voeg(new THREE.SphereGeometry(0.265, 10, 4, 0, PI * 2, 0, PI * 0.45), { pos: [0, 1.56, -0.01], cel: 'stof', ruw: 0.95 }); b.voeg(new THREE.SphereGeometry(0.075, 7, 5), { pos: [0, 1.86, 0], cel: 'stof' });
    for (const k of [-1, 1]) { b.voeg(buis([[k * 0.3, 1.1, 0], [k * 0.55, 1.35, 0.05], [k * 0.72, 1.72, 0.02]], 0.022, 4, 4), { kleur: '#5b4030', metaal: VAST }); b.voeg(buis([[k * 0.6, 1.45, 0.05], [k * 0.75, 1.5, 0.05], [k * 0.86, 1.6, 0.04]], 0.015, 2, 4), { kleur: '#5b4030', metaal: VAST }); }
    return b.klaar();
  },
  startpalen: () => {
    const b = new Bouwer();
    for (const k of [-1, 1]) {
      b.voeg(blok(0.34, 1.35, 0.34, 0.07), { pos: [k * 1.95, 0.55, -0.9], cel: 'hout', ruw: 0.8 }); b.voeg(staaf(0.13, 0.13, 0.2, 14), { pos: [k * 1.95, 1.02, -0.9], rot: [0, 0, PI / 2], ...M.staal });
      for (const y of [0.35, 0.78]) b.voeg(blok(0.38, 0.09, 0.38, 0.03, 1), { pos: [k * 1.95, y, -0.9], ...M.staal, kleur: '#ff7a1a', metaal: 0.2 });
      b.voeg(kussen(0.5, 0.17, 0.5, 3), { pos: [k * 1.95, 1.21, -0.9], ...M.sneeuw }); b.voeg(kussen(1.1, 0.3, 1.1, 6), { pos: [k * 1.95, -0.05, -0.9], ...M.sneeuw });
      b.voeg(buis([[k * 5.6, -0.4, -7], [k * 5.5, 3.4, -7], [k * 4.6, 5.7, -7], [k * 3, 6.2, -7]], 0.13, 16, 10), { kleur: '#16306e', cel: 'metaal', ruw: 0.4, metaal: 0.4 }); b.voeg(kussen(1.4, 0.5, 1.4, 7), { pos: [k * 5.6, 0.2, -7], ...M.sneeuw });
    }
    b.voeg(rooster(3, 14, (u, v) => { const x = mix(-3.1, 3.1, v); return [x, 5.1 + u * 1.35, -6.9 + 0.05 * sin(x * 3)]; }, { om: true }), { cel: 'start', ruw: 0.7, gloei: 0.2 }); b.voeg(kussen(6.2, 0.16, 0.36, 2), { pos: [0, 6.44, -6.95], ...M.sneeuw });
    return b.klaar();
  },
  // --- herkenningspunten
  mast: () => {                       // kabelbaanmast
    const b = new Bouwer(), h = 15, o = { kleur: '#b9343a', cel: 'metaal', ruw: 0.45, metaal: 0.35 };
    for (const x of [-1, 1]) for (const z of [-1, 1]) balkTussen(b, [x * 1.5, -3, z * 1.5], [x * 0.45, h, z * 0.45], 0.22, o);
    for (let i = 0; i < 7; i++) { const y = -1 + i * 2.2, r = mix(1.38, 0.52, (y + 3) / (h + 3)), r2 = mix(1.38, 0.52, (y + 5.2) / (h + 3)); for (const [c, d] of [[[-r, y, r], [r2, y + 2.2, r2]], [[r, y, r], [-r2, y + 2.2, r2]], [[-r, y, -r], [-r2, y + 2.2, r2]], [[r, y, r], [r2, y + 2.2, -r2]]]) balkTussen(b, c, d, 0.09, o); }
    b.voeg(blok(6.4, 0.4, 0.7, 0.08), { pos: [0, h, 0], ...o }); b.voeg(kussen(6.4, 0.3, 0.9, 5), { pos: [0, h + 0.18, 0], ...M.sneeuw });
    for (const x of [-2.8, 2.8]) for (const z of [-0.7, 0, 0.7]) b.voeg(staaf(0.26, 0.26, 0.14, 14), { pos: [x, h + 0.3, z], rot: [0, 0, PI / 2], ...M.donker });
    return b.klaar();
  },
  cabine: () => {
    const b = new Bouwer(), o = { kleur: '#d6202a', ruw: 0.25, metaal: 0.1 };
    b.voeg(blok(2.3, 0.95, 3.1, 0.3, 2), { pos: [0, -4.35, 0], ...o }); b.voeg(blok(2.24, 1.1, 3.04, 0.28, 1), { pos: [0, -3.55, 0], kleur: '#15304a', ruw: 0.06, metaal: 0.6, gloei: 0.12 });
    for (const x of [-1.1, 1.1]) for (const z of [-1.35, -0.45, 0.45, 1.35]) b.voeg(doos(0.09, 1.1, 0.1), { pos: [x, -3.55, z], ...o });
    b.voeg(blok(2.36, 0.4, 3.16, 0.18, 1), { pos: [0, -2.9, 0], ...o }); b.voeg(blok(2.36, 0.12, 3.14, 0.05, 1), { pos: [0, -4.1, 0], kleur: '#fff', ruw: 0.4 }); b.voeg(kussen(2.3, 0.35, 3, 3), { pos: [0, -2.74, 0], ...M.sneeuw });
    b.voeg(buis([[0, -2.8, 0], [0.5, -1.7, 0], [0.45, -0.7, 0], [0, 0.05, 0]], 0.09, 12, 8), { ...M.donker }); b.voeg(blok(0.3, 0.3, 1.5, 0.08), { pos: [0, 0.12, 0], ...M.donker });
    return b.klaar();
  },
  kraan: () => {
    const b = new Bouwer(), o = { kleur: '#d9632a', cel: 'metaal', ruw: 0.55, metaal: 0.25 }, H = 21;
    for (const x of [-4, 4]) { for (const z of [-3, 3]) { b.voeg(blok(0.7, H, 0.7, 0.08, 1), { pos: [x, H / 2 - 3, z], ...o }); b.voeg(blok(1.1, 0.8, 2, 0.15), { pos: [x, -2.6, z], ...M.donker }); } balkTussen(b, [x, 2, -3], [x, 11, 3], 0.3, o); balkTussen(b, [x, 11, -3], [x, 2, 3], 0.3, o); b.voeg(blok(0.5, 0.6, 6.4, 0.06, 1), { pos: [x, 11.5, 0], ...o }); }
    for (const z of [-3, 3]) { b.voeg(blok(8.6, 0.7, 0.6, 0.06, 1), { pos: [0, 12, z], ...o }); balkTussen(b, [-4, 12.2, z], [0, H - 3, z], 0.28, o); balkTussen(b, [4, 12.2, z], [0, H - 3, z], 0.28, o); }
    for (const z of [-1.1, 1.1]) b.voeg(blok(36, 0.6, 0.5, 0.06, 1), { pos: [5, H - 2.7, z], ...o });
    for (let i = 0; i < 17; i++) balkTussen(b, [-12 + i * 2.1, H - 2.7, i % 2 ? -1.1 : 1.1], [-9.9 + i * 2.1, H - 2.7, i % 2 ? 1.1 : -1.1], 0.2, o);
    for (const z of [-1.1, 1.1]) { balkTussen(b, [0, H - 3, z], [0, H + 5.5, 0], 0.4, o); balkTussen(b, [0, H + 5.5, 0], [22, H - 2.5, z], 0.12, M.donker); balkTussen(b, [0, H + 5.5, 0], [-12, H - 2.5, z], 0.12, M.donker); }
    b.voeg(blok(2.4, 2.2, 2.4, 0.2), { pos: [9, H - 4.4, 0], kleur: '#f0f4f8', ruw: 0.4 }); b.voeg(blok(2.44, 0.9, 2.44, 0.1), { pos: [9, H - 4.5, 0], kleur: '#ffd27a', gloei: 1.6, ruw: 0.2 });
    for (const z of [-0.8, 0.8]) balkTussen(b, [15, H - 3, z], [15, 7.4, z], 0.07, M.donker); b.voeg(blok(2.6, 2.6, 6, 0.06, 1), { pos: [15, 6, 0], cel: 'golfplaat', kleur: '#3f86c0', ruw: 0.6 });
    for (const x of [-12, 0, 22]) b.voeg(new THREE.SphereGeometry(0.28, 10, 8), { pos: [x, x ? H - 2 : H + 5.8, 0], kleur: '#ff5a30', gloei: 3 });
    b.voeg(kussen(34, 0.35, 0.8, 3), { pos: [5, H - 2.42, 1.1], ...M.sneeuw });
    return b.klaar();
  },
  schip: () => {                      // ligt in de lengte langs de kade, boeg naar +z
    const b = new Bouwer();
    const romp = (h0, h1, o, f = 1) => b.voeg(rooster(18, 20, (u, v) => {
      const z = mix(-23, 26, u), t = klem((z + 23) / 49), w = 5 * Math.pow(1 - Math.pow(max(0, t - 0.55) / 0.45, 2.2), 0.6) * mix(0.82, 1, glad(0, 0.12, t)), a = v * 2 * PI;
      const hoog = h1 + 2.2 * Math.pow(max(0, t - 0.6) / 0.4, 2), c = sign(cos(a)) * Math.pow(abs(cos(a)), 0.35), s = sign(sin(a)) * Math.pow(abs(sin(a)), 0.5);
      const y = mix(h0, hoog, (s + 1) / 2); return [c * w * f * mix(0.86, 1, (y - h0) / (hoog - h0)), y, z + (t > 0.8 ? (y - h0) * 0.35 * (t - 0.8) * 5 : 0)];
    }, { dicht: true }), o);
    romp(-1, 1.6, { cel: 'romp', kleur: '#a33226', ruw: 0.7 }, 0.985); romp(1.4, 5.4, { cel: 'romp', kleur: '#26406a', ruw: 0.6 });
    romp(5.2, 5.75, { kleur: '#eef3f8', ruw: 0.8 }, 0.96);
    b.voeg(blok(7.6, 3, 8, 0.2), { pos: [0, 7, -15], kleur: '#eef1f4', ruw: 0.5 }); b.voeg(blok(6.8, 2.6, 6.4, 0.2), { pos: [0, 9.7, -15.2], kleur: '#eef1f4', ruw: 0.5 }); b.voeg(blok(8.4, 2.2, 4.4, 0.2), { pos: [0, 12, -14.6], kleur: '#eef1f4', ruw: 0.5 });
    for (const [y, w, d, z] of [[7.1, 7.66, 7.2, -15], [9.8, 6.86, 5.6, -15.2]]) b.voeg(doos(w, 1, d), { pos: [0, y, z], cel: 'ramen', gloei: 0.8, uv: [1, 0.25], ruw: 0.3 });
    b.voeg(doos(8.46, 0.9, 4), { pos: [0, 12.2, -14.6], cel: 'ramen', gloei: 0.8, uv: [1, 0.25], ruw: 0.2 });
    b.voeg(staaf(1.1, 0.9, 3.6, 18), { pos: [0, 14.4, -17], kleur: '#d6402a', ruw: 0.5 }); b.voeg(staaf(0.93, 0.92, 0.7, 18), { pos: [0, 15.9, -17], kleur: '#15181f' });
    for (const [y, w, d, z] of [[8.5, 7.8, 8.2, -15], [13.1, 8.6, 4.6, -14.6]]) b.voeg(kussen(w, 0.45, d, y), { pos: [0, y, z], ...M.sneeuw });
    const kl = ['#c8452e', '#2f7fb0', '#d99a2b', '#3d8a63', '#8b95a3'];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 1 + ((i * 3 + j) % 3); l++) b.voeg(blok(3.2, 2.4, 6, 0.05, 1), { pos: [j ? 1.7 : -1.7, 6.8 + l * 2.45, -6.6 + i * 6.3], cel: 'golfplaat', kleur: kl[(i * 2 + j + l) % 5], ruw: 0.65 });
    b.voeg(staaf(0.2, 0.12, 8, 8), { pos: [0, 10, 21], ...M.donker }); balkTussen(b, [0, 13.8, 21], [0, 14, -14], 0.05, M.donker);
    for (let i = 0; i < 12; i++) b.voeg(new THREE.OctahedronGeometry(0.15), { pos: [0, 13.75, 20 - i * 2.9], kleur: '#ffd27a', gloei: 3 });
    b.voeg(rooster(3, 40, (u, v) => { const a = v * 2 * PI, r = 1 + u * 0.35 + 0.12 * ruis(v * 30, u * 3); return [cos(a) * 5.4 * r, 0.9 * (1 - u) * (0.5 + ruis(v * 24, 2)) - 0.25, sin(a) * 25.5 * r + 1]; }, { dicht: true }), { cel: 'ijs', kleur: '#e6f2fb', ruw: 0.35 });
    return b.klaar();
  },
  loods: () => {
    const b = new Bouwer(), w = 7.5, h = 4.4, d = 15;
    b.voeg(doos(w, h, d), { pos: [0, h / 2 - 0.6, 0], cel: 'golfplaat', kleur: '#a8483a', ruw: 0.75 });
    for (const k of [-1, 1]) b.voeg(rooster(3, 8, (u, v) => { const x = k * mix(0, w / 2 + 0.5, u); return [x, h + 1.9 * (1 - u) - 0.55 + 0.12 * ruis(v * 6, u * 3 + k), mix(-d / 2 - 0.5, d / 2 + 0.5, k > 0 ? 1 - v : v)]; }), { ...M.sneeuw });
    for (const k of [-1, 1]) { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-w / 2, h - 0.6, k * d / 2), new THREE.Vector3(w / 2, h - 0.6, k * d / 2), new THREE.Vector3(0, h + 1.3, k * d / 2)]); if (k < 0) g.setIndex([0, 2, 1]); else g.setIndex([0, 1, 2]); g.computeVertexNormals(); b.voeg(g, { cel: 'golfplaat', kleur: '#a8483a', ruw: 0.75 }); }
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) b.voeg(doos(0.1, 1.2, 2.1), { pos: [k * (w / 2 + 0.03), 2.2, -5.4 + i * 3.6], cel: 'ramen', gloei: 0.85, uv: [0.5, 0.25], ruw: 0.3 });
    for (const k of [-1, 1]) { b.voeg(blok(3.2, 3, 0.12, 0.03, 1), { pos: [0, 0.9, k * (d / 2 + 0.03)], cel: 'golfplaat', kleur: '#33507c', ruw: 0.6 }); b.voeg(blok(0.5, 0.25, 0.5, 0.05), { pos: [0, 2.9, k * (d / 2 + 0.25)], kleur: '#ffcf80', gloei: 3 }); }
    for (let i = 0; i < 26; i++) b.voeg(new THREE.ConeGeometry(0.05, 0.35 + 0.4 * ((i * 5) % 4) / 4, 4, 1, true), { pos: [(i % 2 ? 1 : -1) * (w / 2 + 0.45), h - 0.95, -d / 2 + (i >> 1) * 1.2], rot: [PI, 0, 0], cel: 'ijs', ruw: 0.1 });
    return b.klaar();
  },
  container: () => { const b = new Bouwer(); b.voeg(blok(2.5, 2.5, 6, 0.05, 1), { pos: [0, 1.25, 0], cel: 'golfplaat', ruw: 0.65 }); b.voeg(kussen(2.5, 0.28, 6, 4), { pos: [0, 2.48, 0], ...M.sneeuw }); return b.klaar(); },
  lantaarn: () => {                   // arm wijst naar +x
    const b = new Bouwer();
    b.voeg(staaf(0.17, 0.12, 0.8, 10), { pos: [0, 0.2, 0], ...M.donker }); b.voeg(buis([[0, 0, 0], [0, 3.4, 0], [0.12, 4.3, 0], [0.7, 4.75, 0], [1.25, 4.6, 0]], 0.06, 14, 6), { ...M.donker });
    b.voeg(staaf(0.34, 0.09, 0.3, 14), { pos: [1.25, 4.5, 0], ...M.donker }); b.voeg(new THREE.SphereGeometry(0.2, 9, 6), { pos: [1.25, 4.32, 0], kleur: '#ffd08a', gloei: 3.2 }); b.voeg(kussen(0.5, 0.13, 0.5, 2), { pos: [1.25, 4.62, 0], ...M.sneeuw });
    return b.klaar();
  },
  brug: () => {
    const b = new Bouwer(), W = 17, y = x => 10.2 + 3 * Math.pow(x / W, 2), ty = x => 11.3 + 5 * Math.pow(x / W, 2);
    for (let i = 0; i < 46; i++) { const x = -W + (i + 0.5) * 2 * W / 46; b.voeg(doos(0.6, 0.1, 2), { pos: [x, y(x), 0], rot: [0.03 * sin(i * 3), 0, Math.atan(6 * x / W / W)], cel: 'hout', ruw: 0.9, uv: [0.4, 0.25] }); if (i % 3 !== 1) b.voeg(kussen(0.62, 0.12, 1.9, i), { pos: [x, y(x) + 0.04, 0], ...M.sneeuw }); }
    for (const z of [-1, 1]) { b.voeg(buis(Array.from({ length: 13 }, (_, i) => { const x = -W + i * 2 * W / 12; return [x, ty(x), z]; }), 0.07, 24, 5), { kleur: '#8a6a48', ruw: 0.95 }); for (let i = 0; i <= 22; i++) { const x = -W + i * 2 * W / 22; balkTussen(b, [x, y(x), z], [x, ty(x), z], 0.045, { kleur: '#8a6a48', ruw: 0.95 }); } }
    for (const k of [-1, 1]) for (const z of [-1.2, 1.2]) { b.voeg(staaf(0.32, 0.26, 9, 10), { pos: [k * W, 13.4, z], cel: 'hout', ruw: 0.9 }); b.voeg(kussen(0.8, 0.35, 0.8, 3), { pos: [k * W, 17.8, z], ...M.sneeuw }); }
    for (let i = 1; i < 12; i++) { const x = -W + i * 2 * W / 12; b.voeg(staaf(0.05, 0.003, 0.7 + 0.5 * (i % 3), 5), { pos: [x, y(x) - 0.45, 0.6 * (i % 2 ? 1 : -1)], rot: [PI, 0, 0], cel: 'ijs', ruw: 0.08, gloei: 0.1 }); }
    return b.klaar();
  },
  sterrenwacht: () => {
    const b = new Bouwer(), wit = { kleur: '#dfe8f4', ruw: 0.55 };
    b.voeg(kussen(30, 6.4, 30, 6), { pos: [0, -7, 0], ...M.sneeuw });
    b.voeg(staaf(6.6, 6.2, 5, 36), { pos: [0, 1.2, 0], ...wit }); b.voeg(staaf(6.7, 6.7, 0.5, 36), { pos: [0, 3.9, 0], ...M.staal });
    b.voeg(rooster(14, 40, (u, v) => { const a = v * 2 * PI, e = u * PI / 2, r = 6.2; return [cos(a) * cos(e) * r, 4 + sin(e) * r, sin(a) * cos(e) * r]; }, { dicht: true }), { cel: 'metaal', kleur: '#b8c8dd', ruw: 0.3, metaal: 0.65 });
    // lichtspleet in de koepel, gericht op de baan
    b.voeg(rooster(14, 4, (u, v) => { const e = 0.12 + u * 1.5, a = PI * 0.5 + 0.55 + (v - 0.5) * 0.36 / max(0.25, cos(e)), r = 6.27; return [cos(a) * cos(e) * r, 4 + sin(e) * r, sin(a) * cos(e) * r]; }), { kleur: '#ffd98a', gloei: 3 });
    b.voeg(staaf(0.8, 0.65, 5, 16), { pos: [-2, 9.6, 3.6], rot: [0.6, 0, 0.35], ...M.staal, kleur: '#e8eef8' });
    for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * PI; b.voeg(blok(0.9, 1.3, 0.2, 0.06, 1), { pos: [cos(a) * 6.42, 1.8, sin(a) * 6.42], rot: [0, PI / 2 - a, 0], kleur: '#ffcf78', gloei: 2.6 }); }
    b.voeg(blok(7, 3, 5, 0.2), { pos: [8.5, 0.3, 0], ...wit }); b.voeg(kussen(7.4, 0.6, 5.4, 4), { pos: [8.5, 1.7, 0], ...M.sneeuw }); b.voeg(doos(5.6, 1, 5.1), { pos: [8.8, 0.6, 0], cel: 'ramen', gloei: 0.9, uv: [1, 0.25] });
    b.voeg(rooster(4, 30, (u, v) => { const a = v * 2 * PI; return [cos(a) * (6.7 + u * 1.2), -0.4 + 0.9 * (1 - u) * (0.6 + 0.6 * ruis(v * 14, 1)), sin(a) * (6.7 + u * 1.2)]; }, { dicht: true }), { ...M.sneeuw });
    b.voeg(staaf(0.1, 0.05, 6, 6), { pos: [11, 4.4, 0], ...M.staal }); b.voeg(new THREE.SphereGeometry(0.2, 8, 6), { pos: [11, 7.5, 0], kleur: '#ff4a30', gloei: 3 });
    return b.klaar();
  },
  vuurtoren: () => {
    const b = new Bouwer();
    b.voeg(rooster(12, 24, (u, v) => { const a = v * 2 * PI, r = mix(3.4, 2, Math.pow(u, 0.7)); return [cos(a) * r, u * 24, sin(a) * r]; }, { dicht: true }), { ruw: 0.6, tint: (k, p) => k.set(floor(p.y / 5) % 2 ? '#d8402c' : '#f4f6f8') });
    b.voeg(staaf(2.7, 2.7, 0.5, 24), { pos: [0, 24.2, 0], ...M.donker }); b.voeg(staaf(1.6, 1.6, 2.6, 16), { pos: [0, 25.7, 0], kleur: '#ffe0a0', gloei: 3.4 }); b.voeg(staaf(2.1, 0.2, 1.8, 18), { pos: [0, 27.9, 0], kleur: '#d8402c' });
    b.voeg(kussen(14, 5, 14, 3), { pos: [0, -2, 0], ...M.sneeuw });
    return b.klaar();
  },
  station: () => {                    // bergstation van de kabelbaan
    const b = new Bouwer();
    b.voeg(rooster(14, 22, (u, v) => { const a = v * 2 * PI, r = mix(26, 7, Math.pow(u, 0.7)) * (0.8 + 0.5 * ruis(cos(a) * 3 + u * 4, sin(a) * 3)); return [cos(a) * r, -30 + u * 56, sin(a) * r]; }, { dicht: true }), { cel: 'ijs', ruw: 0.4, tint: (k, p, n) => k.set(n.y > 0.45 ? '#ffffff' : '#7fb0d6') });
    b.voeg(blok(16, 6, 10, 0.5), { pos: [0, 28, 2], kleur: '#c9252d', ruw: 0.4 }); b.voeg(doos(14, 2, 10.2), { pos: [0, 28.4, 2], cel: 'ramen', gloei: 1.2, uv: [1, 0.25] }); b.voeg(blok(18, 1, 12, 0.4), { pos: [0, 31.6, 2], rot: [0.12, 0, 0], kleur: '#f6fafd' });
    b.voeg(blok(5, 5, 6, 0.4), { pos: [-4, 27, 8], ...M.donker }); b.voeg(staaf(0.25, 0.1, 12, 8), { pos: [6, 37, 0], ...M.staal });
    return b.klaar();
  },
};
// Groot bord op de punt van het bos bij een keuzepunt; gespiegeld staat het schans-teken links.
function keuzebord(cel, spiegel) {
  const b = new Bouwer(), breed = 4.4, hoog = 2.2, y = 5.1;
  b.voeg(blok(breed, hoog, 0.14, 0.05, 1), { pos: [0, y, 0], schaal: [spiegel ? -1 : 1, 1, 1], cel, ruw: 0.45, gloei: 0.4 });
  b.voeg(blok(breed + 0.24, hoog + 0.24, 0.08, 0.05, 1), { pos: [0, y, -0.06], kleur: '#f26411', cel: 'metaal', ruw: 0.45, metaal: 0.15 });
  for (const x of [-0.6, 0.6]) b.voeg(staaf(0.12, 0.1, y + 1.4, 8), { pos: [x, (y - 1.4) / 2 + 0.3, -0.18], cel: 'hout', ruw: 0.85 });
  b.voeg(kussen(breed * 0.98, 0.2, 0.34, 2), { pos: [0, y + hoog / 2 + 0.1, -0.02], ...M.sneeuw });
  return b.klaar();
}
function bordGeo(cel, maat, gloei) {
  const b = new Bouwer(), h = maat * 1.02;
  b.voeg(blok(maat, h, 0.1, 0.05, 1), { pos: [0, -0.35 - h / 2, 0], cel, ruw: 0.45, gloei });
  for (const x of [-maat * 0.32, maat * 0.32]) b.voeg(staaf(0.025, 0.025, 0.5, 6), { pos: [x, -0.15, 0], ...M.staal });
  b.voeg(kussen(maat * 0.95, 0.09, 0.2, 2), { pos: [0, -0.37, 0], ...M.sneeuw });
  return b.klaar();
}
// Lichtgevende pistepaal voor de nachtgebieden, in de kleur van het gebied (SFEER.paal).
const gloeipaal = kleur => sjabloon('gloeipaal' + kleur, () => { const b = new Bouwer(); b.voeg(staaf(0.06, 0.05, 0.7, 8), { pos: [0, 0.2, 0], ...M.donker }); b.voeg(staaf(0.05, 0.045, 0.75, 6), { pos: [0, 0.9, 0], kleur, gloei: 2.6, ruw: 0.3 }); b.voeg(doos(0.14, 0.05, 0.14), { pos: [0, 1.3, 0], ...M.donker }); b.voeg(kussen(0.17, 0.07, 0.17), { pos: [0, 1.32, 0], ...M.sneeuw }); return b.klaar(); });
export const vorm = naam => sjabloon(naam, G[naam]);

// Zover (m langs de baan) staat de eerste kleine spar op de neus van het bos achter een keuzepunt: daar is het bos er breed genoeg voor.
export const neusZ = (level, sp) => { let z = sp.zK + 1; while (z < sp.zB && uitwijk(level, z) - I.lijn - 0.55 < 0.26 * 1.75) z += 0.2; return z; };
export const MUNT_H = 0.9;                   // zo hoog hangt een losse munt boven de piste
const BOMEN = 31, TUSSENBOMEN = 28, HEUVELBOMEN = 26, ROTSEN = 22, WAGENS = 3;   // hoogstens zoveel tegelijk in beeld: bomen per soort naast de piste, bomen tussen de routes, bomen achter een doodlopend eind, rotsen per soort
const VOL22 = [23, 22, 20, 14];              // dezelfde vier grenzen voor baan 41-100; gemeten met de bot blijft het zwaarste beeld daarmee onder 146.000

// ---------------------------------------------------------------- alles wat bij één level hoort
export function maakWereld(level) {
  const mat = materialen(), pad = maakPad(level), H = maakHoogte(level), groep = new THREE.Group(), strooi = [], lampen = [], eigen = [];
  // g = de vorm van het landschap, sf = het licht van het gebied; een racebaan houdt het decor van 2.1 (vormNr)
  const nr = vormNr(level), rnd = toeval(nr * 7919), g = landVan(level.g), sf = SFEER[level.g], eind = level.lengte + 215;
  const kloven = gatenVan(level), laag = vluchtstroken(level), splitsingen = level.splitsingen ?? [];
  const bijKloof = (z, m) => kloven.some(k => z > k.z0 - m && z < k.z1 + m);
  const uw = z => uitwijk(level, z);
  const mid = o => (o.route ? o.route * uw(o.z) : 0);        // midden van de piste waar dit object op staat
  const opzij = (z, x) => x + sign(x) * uw(z);               // decor naast de piste schuift mee naar buiten
  const zet = (z, x, h, { rot = 0, s = 1, sy = s, vlak = true, kleur } = {}) => ({ z, kleur, m: pad.matrix(z, x, h, new THREE.Matrix4(), vlak).multiply(new THREE.Matrix4().makeRotationY(rot)).scale(new THREE.Vector3(s, sy, s)) });
  const strooien = (geo, m, items, opt) => { if (!items.length) return null; const s = new Strooi(geo, m, items, opt); strooi.push(s); groep.add(s.mesh); return s; };
  const lampPunt = new THREE.Vector3(), lamp = (z, x, h, kleur, maat) => { pad.punt(z, x, h, lampPunt); lampen.push({ x: lampPunt.x, y: lampPunt.y, z: lampPunt.z, kleur, maat }); };

  const terrein = maakTerrein(level, pad, H);
  groep.add(terrein);

  // hindernissen; de volgorde in items is gelijk aan die in objecten (oplopend in z). Op een route staan ze rond het routemidden.
  const obj = s => level.objecten.filter(o => o.soort === s), dingen = { schaduw: 42, ontvang: true, ver: 230 }, voorbij = { ...dingen, achter: 4 };   // weg voordat de camera (7 m achter) erin zit
  const balken = obj('balk'), wagens = obj('wagen'), blokken = obj('blok').flatMap(o => o.lijnen.map(l => ({ o, l }))), munten = obj('munt');
  const lagen = {
    balk: strooien(vorm('balk'), mat.ding, balken.map(o => ({ ...zet(o.z, mid(o), 0, { vlak: false }), id: o.id })), dingen),
    blok: strooien(vorm('ijsblok'), mat.ijs, blokken.map(({ o, l }) => ({ ...zet(o.z, mid(o) + l * I.lijn, 0, { vlak: false, rot: (l + o.id) % 2 ? 0 : 0.12 }), id: o.id })), dingen),
    // in een splitsing staan er op beide routes wagens: alleen de drie dichtstbijzijnde tekenen (WAGENS)
    wagen: strooien(vorm('wagen'), mat.ding, wagens.map(o => ({ ...zet(o.z, mid(o), 0, { vlak: false }), id: o.id })), { ...voorbij, max: WAGENS }),
    wiel: strooien(vorm('wiel'), mat.ding, wagens.flatMap(o => [0, 1, 2, 3].map(w => ({ ...zet(o.z, mid(o), 0, { vlak: false }), w }))), { ...voorbij, schaduw: 25, max: 4 * WAGENS }),
    munt: strooien(vorm('munt'), mat.ding, munten.map(o => ({ ...zet(o.z, mid(o) + o.lijn * I.lijn, MUNT_H, { vlak: false }), id: o.id })), { ...voorbij, schaduw: 25 }),
  };
  // dieren: lijf en losse poten per soort
  const dieren = Object.entries(DIEREN).flatMap(([dier, def]) => {
    const op = obj('dier').filter(o => o.dier === dier); if (!op.length) return [];
    const maak = (deel, items) => ({ dier, strooi: strooien(sjabloon(dier + deel, def[deel]), mat.ding, items, voorbij) });
    const lijven = op.flatMap(o => def.aantal.map(d => ({ ...zet(o.z - d[1], mid(o), 0, { vlak: false }), o, d })));
    return [maak('lijf', lijven), ...(def.poot ? [maak('poot', lijven.flatMap(q => def.heupen.map(heup => ({ ...q, heup }))))] : [])];
  });
  strooien(vorm('balkpaal'), mat.ding, balken.map(o => zet(o.z, mid(o), 0, { vlak: false })), dingen);
  strooien(vorm('rails'), mat.ding, wagens.map(o => zet(o.z, mid(o), 0, { vlak: false })), { ...dingen, schaduw: 0, max: WAGENS + 1 });
  strooien(vorm('turbo'), mat.ding, level.turbos.map(o => zet(o.z, mid(o) + o.lijn * I.lijn, 0.03, { vlak: false })), { ...dingen, schaduw: 0 });
  for (const o of level.turbos) for (const k of [-1, 1]) lamp(o.z - 1.5, mid(o) + o.lijn * I.lijn + k * 1.35, 0.4, '#ffd21a', 1.6);
  // schansen: breed over de hele piste, of smal op één lijn (aan het eind van een doodlopende route)
  const schansen = obj('schans'), schansX = o => mid(o) + (o.lijn ?? 0) * I.lijn;
  strooien(vorm('schans'), mat.ding, schansen.filter(o => o.lijn === undefined).map(o => zet(o.z, mid(o), 0, { vlak: false })), dingen);
  strooien(vorm('schansSmal'), mat.ding, schansen.filter(o => o.lijn !== undefined).map(o => zet(o.z, schansX(o), 0, { vlak: false })), dingen);
  // wegwijzers: een portaal met pijlen boven de vrije lijnen en kruisen boven de dichte; bij een smalle schans ruim voor de aanloop
  // 2.2: ook een kloof met een brug (pijl boven de bruglijn) en een sprongkloof (portaal met springborden waar de afzet begint)
  const stuur = level.objecten.filter(o => o.s || o.soort === 'blok' || o.lijn !== undefined && o.soort === 'schans' || o.soort === 'kloof' && o.brug !== undefined), borden = stuur.filter(o => !o.dier);
  // ook de kloof achter een brede schans krijgt zijn bord (spec 2.2 §4): springborden boven de aanloop; wie daar drukt, maakt een salto
  const sprongen = kloven.filter(k => k.sprong).map(k => k.o), springbord = [...sprongen, ...kloven.filter(k => k.echt && !k.o).map(k => schansen.find(o => o.z === k.z0 && !o.route && o.lijn === undefined)).filter(Boolean)];
  const bordZ = o => o.z - (o.soort === 'schans' ? I.schansAanloop + 2.5 : o.soort === 'kloof' ? (o.brug === undefined ? afzet(level, o) : 2) : 1.5);
  const wijzer = { ver: 180 };       // in een splitsing staan er op beide routes portalen: iets later in beeld
  // route in elk item: het beeld laat de portalen van de andere route weg zodra er gekozen is (spec 2.0 §6)
  const bordOp = (o, x, h) => ({ ...zet(bordZ(o), mid(o) + x, h, { vlak: false }), route: o.route || 0 });
  const vrij = o => (o.s ? [o.s] : o.soort === 'kloof' ? [o.brug] : o.lijn !== undefined ? [o.lijn] : [-1, 0, 1].filter(l => !o.lijnen.includes(l)));
  const wijzers = [
    strooien(vorm('portaal'), mat.ding, [...borden, ...springbord].sort((a, b) => a.z - b.z).map(o => bordOp(o, 0, 0)), { ...dingen, schaduw: 0, ...wijzer }),
    strooien(vorm('bordPijl'), mat.ding, borden.flatMap(o => vrij(o).map(l => bordOp(o, l * I.lijn, 5.3))), { ...voorbij, ...wijzer }),
    strooien(vorm('bordKruis'), mat.ding, borden.flatMap(o => [-1, 0, 1].filter(l => !vrij(o).includes(l)).map(l => bordOp(o, l * I.lijn, 5.3))), { ...voorbij, ...wijzer }),
    strooien(vorm('bordSpring'), mat.ding, springbord.flatMap(o => [-1, 0, 1].map(l => bordOp(o, l * I.lijn, 5.3))), { ...voorbij, ...wijzer }),
  ].filter(Boolean);
  for (const o of balken) for (const k of [-1, 1]) lamp(o.z, mid(o) + k * 4.82, 1.18, '#ff8a2a', 0.8);

  // kloven (2.2): brug van planken op de bruglijn, hoge palen met een lamp op beide oevers, schrikhekken naast de piste
  {
    const deel = [], schoor = [], kop = [], hek = [];
    for (const k of kloven) if (k.echt) {
      const xm = z => k.route * uw(z);
      for (const kant of [-1, 1]) hek.push(zet(k.z0 - 0.7, xm(k.z0) + kant * 5.7, 0, { vlak: false, rot: kant * -0.3 }));
      if (k.brug === undefined) continue;
      const bx = z => xm(z) + k.brug * I.lijn, n = round((k.z1 - k.z0) / 2);
      for (let i = 0; i < n; i++) { const z = k.z0 + (i + 0.5) * (k.z1 - k.z0) / n; deel.push(zet(z, bx(z), 0, { vlak: false })); if (i % 4 === 2) schoor.push(zet(z, bx(z), 0, { vlak: false })); }
      for (const z of [k.z0 - 0.15, k.z1 + 0.15]) { kop.push(zet(z, bx(z), 0, { vlak: false })); for (const kant of [-1, 1]) lamp(z, bx(z) + kant * (I.smal + 0.2), 2.52, '#ff9430', 2.4); }
    }
    strooien(vorm('brugdeel'), mat.ding, deel, { ...dingen, schaduw: 0 });
    strooien(vorm('brugschoor'), mat.ding, schoor, { ...dingen, schaduw: 0 });
    strooien(vorm('brugkop'), mat.ding, kop, voorbij);   // weg voordat de camera ertussendoor gaat
    strooien(vorm('kloofbaken'), mat.ding, hek, { ...dingen, schaduw: 30 });
  }

  // start, finish, publiek, vlaggen
  strooien(vorm('startpalen'), mat.ding, [zet(0, 0, 0, { vlak: false })], dingen);
  strooien(vorm('finish'), mat.ding, [zet(level.lengte, 0, 0, { vlak: false })], { ...dingen, schaduw: 30 });
  const vl = [], VK = ['#f2560c', '#ffffff', '#1d4fd0', '#ffc21a'];
  const vlag = (z, x, h, k, s = 1) => vl.push(zet(z, x, h, { kleur: VK[k % 4], s, rot: 0.25 }));
  // bij een smalle schans geen vlag op de lip: daar zwenkt de camera overheen
  schansen.forEach(o => [-1, 1].forEach(k => { const smal = o.lijn !== undefined, x = schansX(o) + k * (smal ? 1.65 : 4.8); if (!smal) vlag(o.z - 0.1, x, 3.05, 0, 1.1); vlag(o.z - 5, x, 1.65, 0, 0.9); }));
  const popKl = ['#e8412c', '#2f7fe0', '#ffb020', '#2fae6a', '#e8f0ff'], pop = [], mastje = [];
  for (let i = 0; i < 14; i++) { const k = i % 2 ? 1 : -1, z = level.lengte - 13 + floor(i / 2) * 3.4 + rnd(), x = k * (6.6 + rnd() * 2); pop.push({ ...zet(z, x, H(z, x) - 0.08, { rot: k * -1.15 + (rnd() - 0.5) * 0.5, s: 0.85 + rnd() * 0.4, kleur: popKl[floor(rnd() * 5)] }) }); }
  for (let i = 0; i < 12; i++) { const k = i % 2 ? 1 : -1, z = level.lengte - 26 + floor(i / 2) * 5; mastje.push(zet(z, k * 5.7, 0.2, { sy: 2.5, s: 1.2 })); vlag(z, k * 5.7, 3.3, i >> 1, 1.2); }
  const poppen = strooien(vorm('sneeuwpop'), mat.ding, pop, { ...dingen, schaduw: 25, ver: 120 });
  strooien(vorm('vlag'), mat.stof, vl, { schaduw: 30 });

  // palen langs de buitenrand van de piste geven snelheid
  const paal = [];
  for (let z = 6; z < eind; z += 9) if (!bijKloof(z, 5)) for (const k of [-1, 1]) {
    const x = k * (5.35 + uw(z)), rand = buiten(level, z, x); if (rand < 0.4 || rand > 1.2) continue;   // geen piste meer: geen paal
    paal.push(zet(z, x, 0.35)); if (sf.paal) lamp(z, x, 1.25, sf.paal[1], 1.5);
  }
  strooien(sf.paal ? gloeipaal(sf.paal[0]) : vorm('paal'), mat.ding, paal.concat(sf.paal ? [] : mastje), { schaduw: 26 });

  // bomen en rotsen naast de piste
  const bomen = [[], [], []], rotsen = [[], []];
  // geen bomen of rotsen in een kloof, en ook niet in de geul waarmee een echte kloof het land in loopt
  const inGeul = (z, x) => kloven.some(k => k.echt && z > k.z0 - 3 && z < k.z1 + 3 && abs(x - k.route * uw(z)) < KLOOF + GEUL - 2);
  const dichtheid = [0.38, 0.34, 0.5, 0.55][g], vrijVan = (z, x) => !(bijKloof(z, 3) && abs(x) < KLOOF + 2.5) && !inGeul(z, x) && !(z > level.lengte - 34 && z < level.lengte + 16 && abs(x) < 11);
  for (let z = -30; z < eind; z += 1.5) for (const k of [-1, 1]) {
    const ax = 8.6 + Math.pow(rnd(), 1.5) * 44, zz = z + rnd() * 1.5, x = k * (ax + uw(zz)), bos = ruis(zz * 0.035 + nr, k * 5 + ax * 0.02);
    if (g === 1 && (k > 0 || ax < 20)) continue;
    if (!vrijVan(zz, x) || rnd() > dichtheid * (0.35 + bos * 1.5)) continue;
    const h = H(zz, x), steil = max(abs(H(zz, x + 0.8) - h), abs(H(zz + 0.8, x) - h));
    if (steil > 0.85) continue;
    const s = 0.62 + rnd() * 0.65;
    bomen[floor(rnd() * 3)].push(zet(zz, x, h - 0.1, { rot: rnd() * 6, s, sy: s * (0.9 + rnd() * 0.25) }));
  }
  for (let z = -20; z < eind; z += 4.5) for (const k of [-1, 1]) {
    if (rnd() > (g === 1 ? 0.25 : 0.55)) continue;
    const zz = z + rnd() * 4, ax = 7.6 + Math.pow(rnd(), 2) * 16, x = k * (ax + uw(zz)); if (!vrijVan(zz, x) || (g === 1 && (k > 0 || ax > 9))) continue;
    const s = 0.45 + Math.pow(rnd(), 2) * 1.7; if (ax - s < 6.9 || abs(H(zz, x + 0.8) - H(zz, x)) > 0.7) continue;
    const it = zet(zz, x, H(zz, x) + s * 0.12, { rot: rnd() * 6, s, sy: s * (0.8 + rnd() * 0.5) }); rotsen[floor(rnd() * 2)].push(it);
  }

  // splitsingen: bos en rotsen tussen de routes, een punt met bord op het keuzepunt, een wand met bos waar een route doodloopt
  const tussen = [], heuvel = [], bord = { bordKeuze: [], bordKeuzeL: [], bordKeuzeR: [] }, LANG = vluchtLang(level);
  const boom = (z, x, s, naar = tussen) => naar.push(zet(z, x, H(z, x) - 0.1, { rot: rnd() * 6, s, sy: s * (0.9 + rnd() * 0.25) }));
  const rots = (z, x, s, soort = floor(rnd() * 2), diep = 0) => rotsen[soort].push(zet(z, x, H(z, x) + s * 0.12 - diep, { rot: rnd() * 6, s, sy: s * (0.8 + rnd() * 0.5) }));
  for (const sp of splitsingen) {
    // Rots en bord op de punt van het bos: pas waar ook de camera achter een slee op de binnenste lijn er ruim langs kan.
    let zP = sp.zK; while (zP < sp.zB && uw(zP) - I.lijn - 0.7 < 3) zP += 0.5;
    const inVlucht = z => inStrook(laag, z);
    rots(zP, 0, 1.05, 0, 0.3); rots(zP + 2.2, 0.4, 0.6, 1); rots(zP + 1.4, -0.7, 0.55, 0);   // laag en breed: de camera komt er vlak langs
    bord[sp.dood ? (sp.dood < 0 ? 'bordKeuzeL' : 'bordKeuzeR') : 'bordKeuze'].push(zet(zP - 0.4, 0, 0));
    // De neus van het bos begint vlak na het keuzepunt: kleine sparren, zo breed als het bos daar is (wie in het midden blijft, rijdt ertegen).
    for (let i = 0, z = neusZ(level, sp); i < 3 && z < zP - 2.5; i++, z += 1.6) boom(z, 0, min(0.45, (uw(z) - I.lijn - 0.55) / 1.75));
    for (let i = 0; i < 3; i++) boom(zP + 4 + i * 2.3, (i - 1) * 0.8, 0.5 + i * 0.12);
    for (let z = zP + 11, i = 0; z < sp.zE - 3; z += 2.6, i++) {
      const zz = z + rnd() * 1.6, ruimte = min(uw(zz) - HALF - 2.1, 2.1); if (ruimte < 0.2) continue;
      const klein = inVlucht(zz);    // hier vliegt de slee overheen: jonge boompjes en lage stenen
      boom(zz, (i % 2 ? 1 : -1) * (0.25 + rnd() * 0.75) * ruimte, klein ? 0.24 + rnd() * 0.1 : 0.6 + rnd() * 0.45);
      if (rnd() < 0.3) rots(zz + 1.3, (rnd() * 2 - 1) * ruimte, klein ? 0.4 + rnd() * 0.3 : 0.55 + rnd() * rnd() * 1.1);
    }
    if (!sp.dood) continue;
    const e = sp.zD + EIND, c = z => sp.dood * uw(z), lijn = level.objecten.find(o => o.over && o.z === sp.zD).lijn;
    // Zoveel staat (z, x) aan de bergkant van de vlucht op lijn l (m). De snelste vlucht zwenkt het laatst naar de andere
    // route, en in de vlucht kan de speler nog een lijn opschuiven.
    const berg = (z, x, l) => (x - c(z) * (1 - 2 * glad(0, 1, (z - sp.zD) / LANG))) * sp.dood - l * I.lijn;
    for (let i = 0; i < 6; i++) {    // rotsen op de wand: groot waar geen slee komt, laag in de sneeuw waar hij overheen kan vliegen
      const z = e + 1.7 + rnd() * 1.2, x = c(e) + (i - 2.5) * 1.75 + (rnd() - 0.5) * 0.6, s = 0.85 + rnd() * 0.35, d = berg(z, x, lijn * sp.dood);
      if (abs(d) < 5.1) rots(z, x, 0.6, 1, 0.75); else rots(z, x, d < 0 ? s * 0.55 : s, i % 2, 0.35);   // d < 0: daar zwenkt de camera overheen
    }
    // heuvel met bos achter de wand: vooraan dicht, verderop dunner; onder en naast de vlucht geen bomen
    for (let z = e + 11; z < min(e + 62, (sp.zC + sp.zE) / 2); z += z < e + 27 ? 2.2 : 3.3) for (let j = 0; j < (z < e + 27 ? 2 : 1); j++) {
      const zz = z + rnd() * 2, x = c(zz) + (rnd() * 2 - 1) * 7.5; if (buiten(level, zz, x) < 2.2 || (inVlucht(zz) && berg(zz, x, 1) < 3.5)) continue;
      boom(zz, x, 0.7 + rnd() * 0.5, heuvel);
    }
  }
  // De banen van 2.2 zijn voller (kloven, bruggen, meer hindernissen): daar staan iets minder bomen en rotsen tegelijk in
  // beeld, anders komt het zwaarste beeld boven de grens van 150.000 driehoeken. Baan 1-40 en de racebanen blijven gelijk.
  const [nB, nT, nH, nR] = level.g > 3 ? VOL22 : [BOMEN, TUSSENBOMEN, HEUVELBOMEN, ROTSEN];
  bomen.forEach((b, i) => strooien(boomGeo(i), mat.boom, b, { schaduw: 34, diepte: mat.boomSchaduw, ver: 150, max: nB }));
  strooien(boomGeo(3), mat.boom, tussen, { schaduw: 30, diepte: mat.boomSchaduw, ver: 130, max: nT });
  strooien(boomGeo(3), mat.boom, heuvel, { schaduw: 30, diepte: mat.boomSchaduw, ver: 115, max: nH });   // eigen laag: het bos tussen de routes dringt ze niet uit beeld
  rotsen.forEach((r, i) => strooien(rotsGeo(i), mat.steen, r, { schaduw: 30, ontvang: true, ver: 150, max: nR }));
  for (const [naam, lijst] of Object.entries(bord)) strooien(vorm(naam), mat.ding, lijst, { ...dingen, schaduw: 30 });

  const wereld = { level, pad, H, groep, strooi, lagen, wijzers, dieren, wagens, balken, blokken, munten, stuur, vrij, mid, kloven, spring: [...balken, ...sprongen].sort((a, b) => a.z - b.z), lampen, terrein, poppen, eigen, beweeg: null };
  [gletsjer, haven, ravijn, noorden][g](wereld, { zet, strooien, lamp, rnd, eind, bijKloof, mat, uw, opzij });
  return wereld;
}

function gletsjer(w, { zet, strooien, eind, mat }) {    // rode kabelbaan rechts van de piste; staat ver genoeg weg om ook langs een splitsing recht te blijven
  const X = 17.5, st = 58, mast = [], p = new THREE.Vector3(), lijn = [[], []], top = z => max(0, w.H(z, X)) + 15.3;
  for (let z = 26; z < eind + st; z += st) mast.push(zet(z, X, w.H(z, X)));
  strooien(vorm('mast'), mat.ding, mast, { ver: 230, achter: 20 });
  const kabelH = z => { const f = (z - 26) / st, i = floor(f), t = f - i; return mix(top(26 + i * st), top(26 + (i + 1) * st), t) - 4 * 2.6 * t * (1 - t); };
  const b = new Bouwer();
  [-2.8, 2.8].forEach((dx, k) => { for (let z = -32; z < eind; z += 4) { w.pad.punt(z, X + dx, kabelH(z), p); lijn[k].push([p.x, p.y, p.z]); } b.voeg(buis(lijn[k], 0.045, lijn[k].length, 4), { kleur: '#28303c', ruw: 0.5 }); });
  const kabel = new THREE.Mesh(b.klaar(), mat.ding); w.groep.add(kabel); w.eigen.push(kabel.geometry);
  const cab = [], stap = 36;
  for (let z = -20; z < eind - 20; z += stap) for (const k of [0, 1]) cab.push({ ...zet(z + k * 17, X + (k ? 2.8 : -2.8), 0), k });
  const s = strooien(vorm('cabine'), mat.ding, cab, { ver: w.level.g > 3 ? 115 : 165, achter: 30 }), m = new THREE.Matrix4(), basisZ = s.items.map(i => i.z);   // 2.2: iets minder ver, zie VOL22
  w.beweeg = t => { for (let i = s.i0; i < s.i1; i++) { const it = s.items[i], z = basisZ[i] + (((t * 2.4 + 18) % stap) - 18) * (it.k ? 1 : -1); s.zet(i, w.pad.matrix(z, X + (it.k ? 2.8 : -2.8), kabelH(z), m, true)); } };
}
function haven(w, { zet, strooien, lamp, rnd, eind, bijKloof, mat, uw, opzij }) {
  const kraan = [], loods = [], cont = [], lan = [], schip = [], KL = ['#c8452e', '#2f7fb0', '#d99a2b', '#3d8a63', '#8b95a3'];
  for (let z = 48; z < eind; z += 86) kraan.push(zet(z, opzij(z, 15.2 + 7), 0.1, { rot: 0 }));
  for (let z = 92; z < eind; z += 172) schip.push(zet(z, opzij(z, 33), -2.7, { rot: 0.03 }));
  for (let z = 14; z < eind; z += 23 + rnd() * 9) if (!bijKloof(z, 9)) loods.push(zet(z, opzij(z, -13.6 - rnd() * 1.5), 0.5, { rot: 0, kleur: ['#ffffff', '#c9d6e6', '#ffe2c0'][floor(rnd() * 3)] }));
  for (let z = 6; z < eind; z += 7.2) if (rnd() < 0.62 && !kraan.some(k => abs(k.z - z) < 8) && !bijKloof(z, 5)) { const x = opzij(z, 10.6 + rnd() * 1.4), n = 1 + floor(rnd() * 2.6); for (let i = 0; i < n; i++) cont.push(zet(z + i * 0.2, x + i * 0.12, i * 2.56, { rot: (rnd() - 0.5) * 0.08, kleur: KL[floor(rnd() * 5)] })); }
  for (let z = 10; z < eind; z += 22) if (!bijKloof(z, 4)) for (const k of [-1, 1]) { const zz = z + (k > 0 ? 11 : 0); if (bijKloof(zz, 3)) continue; const x = opzij(zz, k * 7); lan.push(zet(zz, x, w.H(zz, x), { rot: k > 0 ? PI : 0 })); lamp(zz, x - k * 1.25, 4.3, '#ffb45a', 3.4); }
  for (const k of kraan) { lamp(k.z, 22.2 + 9 + uw(k.z), 16.8, '#ffc070', 4); lamp(k.z, 22.2 + uw(k.z), 27, '#ff5030', 2.5); }
  const o = { ver: 225, achter: 34 }, vol = w.level.g > 3;   // 2.2: iets minder containers en lantaarns tegelijk, zie VOL22
  strooien(vorm('kraan'), mat.ding, kraan, o); strooien(vorm('schip'), mat.ding, schip, { ver: 235, achter: 60 }); strooien(vorm('loods'), mat.ding, loods, { ...o, schaduw: 0, max: 8 }); strooien(vorm('container'), mat.ding, cont, { ...o, schaduw: 34, ontvang: true, max: vol ? 23 : 30 }); strooien(vorm('lantaarn'), mat.ding, lan, { ...o, schaduw: 34, max: vol ? 13 : 16 });
}
function ravijn(w, { zet, strooien, rnd, eind, bijKloof, mat, uw }) {
  const brug = [], b = new Bouwer(); b.extra = [];
  // een brug over de piste staat nooit in een splitsing
  const bezet = z => bijKloof(z, 6) || w.level.objecten.some(o => abs(o.z - z) < 5) || (w.level.splitsingen ?? []).some(sp => z > sp.zA - 12 && z < sp.zE + 12);
  for (let z = 74; z < eind; z += 118) { let zz = z; while (bezet(zz)) zz += 3; if (zz < z + 110) brug.push(zet(zz, 0, 0)); }
  strooien(vorm('brug'), mat.ding, brug, { ver: 225, achter: 20 });
  // bevroren watervallen volgen de vorm van de rotswand
  const p = new THREE.Vector3(), delen = [];
  let kant = 1;
  for (let z = 22; z < eind; z += 24 + rnd() * 16, kant = rnd() < 0.72 ? 1 : -1) {
    if (bijKloof(z, 9)) continue;
    const br = 5 + rnd() * 5, zd = rnd() * 99, bb = new Bouwer(); bb.extra = [];
    const [, hw] = w.H.muur(z, kant), hoog = hw * 0.98, nu = 16, nv = 26, plek = new Float32Array((nu + 1) * (nv + 1));
    for (let j = 0; j <= nv; j++) { const zz = z + (j / nv - 0.5) * br, ver = uw(zz); let ax = 7.4 + ver; for (let i = 0; i <= nu; i++) { const h = i / nu * hoog; while (ax < 19 + ver && w.H(zz, kant * ax) < h) ax += 0.12; plek[i * (nv + 1) + j] = ax; } }
    for (let r = 0; r < 3; r++) for (let j = 1; j < nv; j++) for (let i = 0; i <= nu; i++) { const q = i * (nv + 1) + j; plek[q] = min(plek[q], (plek[q - 1] + plek[q] + plek[q + 1]) / 3); }
    const vlak = (dik, sm) => rooster(nu, nv, (u, v) => {
      const i = round(u * nu), j = round(v * nv), s = (v - 0.5) * 2, zz = z + s * br / 2 * sm * (1 - 0.18 * u), rand = Math.pow(max(0, 1 - s * s), 0.5);
      const rib = 0.55 + 0.9 * kam(v * 5 + zd, u * 0.35 + zd, 2), voet = Math.exp(-u * 7) * 1.3;
      const ax = plek[i * (nv + 1) + j] - rand * (dik * rib + voet) + 0.25;
      w.pad.punt(zz, kant * ax, u * hoog + (u > 0.97 ? 0.35 : 0) - (u === 0 ? 0.4 : 0), p); return [p.x, p.y, p.z];
    });
    const geo = vlak(1.35, 1);
    if (kant > 0) { const ix = geo.index.array; for (let t = 0; t < ix.length; t += 3) { const q = ix[t]; ix[t] = ix[t + 1]; ix[t + 1] = q; } }
    geo.computeVertexNormals();
    // de normaal moet naar de baan wijzen
    const N = geo.attributes.normal, mid = floor(N.count / 2); if (N.getX(mid) * kant > 0) { const ix = geo.index.array; for (let t = 0; t < ix.length; t += 3) { const q = ix[t]; ix[t] = ix[t + 1]; ix[t + 1] = q; } geo.computeVertexNormals(); }
    bb.voeg(geo, { tint: (k, q, n) => { const t = klem(0.75 + n.y * 0.5); k.setRGB(0.95 * t + 0.1, t + 0.1, t + 0.14); } });
    const N2 = nv + 1; for (let i = 0; i < geo.attributes.position.count; i++) bb.extra[i] = i < N2 * 1.5 || i >= N2 * nu ? 0.8 : -1;
    const m = new THREE.Mesh(bb.klaar(), mat.ijs); m.receiveShadow = true; m.userData.z = [z - br, z + br]; w.groep.add(m); w.eigen.push(m.geometry); delen.push(m);
  }
  w.delen = delen;
}
function noorden(w, { zet, strooien, lamp, eind, mat, opzij }) {
  const st = [];
  for (let z = 105; z < eind; z += 190) { const x = opzij(z, 27); st.push(zet(z, x, w.H(z, x) + 1.2, { rot: 0, s: 1.05 })); lamp(z, x - 4, w.H(z, x) + 10, '#ffd084', 14); lamp(z, x, w.H(z, x) + 3, '#ffc878', 7); }
  strooien(vorm('sterrenwacht'), mat.ding, st, { ver: 235, achter: 34 });
}

// Groot herkenningspunt aan de horizon; komt tijdens de rit langzaam dichterbij.
export function maakBaken(g0) {
  const mat = materialen(), g = new THREE.Group(), gebied = landVan(g0);
  const zet = (naam, x, y, z, s, ry = 0) => { const o = new THREE.Mesh(vorm(naam), mat.dingVer); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry; o.frustumCulled = false; g.add(o); };
  if (gebied === 0) zet('station', 74, -10, -40, 1.25, -0.35);
  if (gebied === 1) { zet('vuurtoren', 62, -14, -20, 1.5); zet('kraan', 104, -10, -60, 1.7, 0.4); }
  if (gebied === 2) zet('brug', 0, -4, -20, 2.6);
  if (gebied === 3) { zet('sterrenwacht', 62, 0, -30, 2.3, 0.3); }
  return g;
}
