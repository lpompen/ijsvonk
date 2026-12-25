// Weergave van IJsvonk met three.js (lokale kopie). Leest alleen de spelstand; bevat geen spelregels.
import * as THREE from './vendor/three.module.js';
import { I } from './config.js';
import { landVan, levelVoor, wagenX } from './levels.js';   // uitwijk van de routes komt uit de tabel van het pad (w.pad.uitwijk)
import { nieuweCamera, stapCamera } from './camera.js';
import { middellijn } from './baan.js';
import { DIEREN } from './dieren.js';
import { SLEEEN } from './winkel.js';
import { Bouwer, MUNT_H, SFEER, U, afzet, blok, glad, maakBaken, maakBergen, maakLucht, maakWereld, materialen, neusZ, rooster, ruis, staaf } from './decor.js';
import { maakRijder, maakSlee, maakTegenstander } from './slee.js';
import { KLEUREN } from './samen.js';

const { sin, cos, PI, abs, min, max, exp, floor } = Math;
const klem = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const TREK = 1.35;                    // zichtbare meters achteruit bij volle trek
const DEELTJES = 520, SPOOR = 96, SPOORTIJD = 3;

export function maakView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const mat = materialen(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(56, 4 / 3, 0.25, 900);
  scene.fog = new THREE.FogExp2('#cfe2ef', 0.007);
  const hemel = new THREE.HemisphereLight('#ffffff', '#ffffff', 1), zon = new THREE.DirectionalLight('#ffffff', 3);
  zon.castShadow = true; zon.shadow.mapSize.set(1024, 1024); zon.shadow.bias = -0.0006; zon.shadow.normalBias = 0.035; zon.shadow.radius = 2.5;
  Object.assign(zon.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 110 });
  scene.add(hemel, zon, zon.target);

  const lucht = maakLucht(), achter = new THREE.Group(), pmrem = new THREE.PMREMGenerator(renderer), omgeving = [];
  achter.add(lucht.bol); scene.add(achter);
  const bergen = [], bakens = [];

  // --- slee en rijder
  const figuur = new THREE.Group(), kantel = new THREE.Group(), sleeHouder = new THREE.Group(), rijder = maakRijder();
  kantel.add(sleeHouder, rijder.groep); figuur.add(kantel); scene.add(figuur);
  const sleeen = new Map(); let slee = null, sleeId = '';

  // --- schaduw onder de slee en landingsring
  const vlak = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
  const schim = new THREE.Mesh(vlak, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uS: { value: 0.5 }, uZ: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; uniform float uS, uZ; void main() { float d = pow(pow(abs(vU.x), 2.6) + pow(abs(vU.y), 2.6), 1. / 2.6); gl_FragColor = vec4(.03, .09, .2, uS * (1. - smoothstep(mix(.35, .0, uZ), 1., d))); }',
  }));
  const ring = new THREE.Mesh(vlak, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uT: { value: 0 }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vU; uniform float uT, uA; void main() { float d = length(vU), f = fwidth(d) + .01, r = .80 - .12 * uT;
  float a = smoothstep(r - .13 - f, r - .13, d) * (1. - smoothstep(r, r + f, d)); float h = atan(vU.y, vU.x) * 1.2732 + uT; a *= smoothstep(.08, .16, abs(fract(h) - .5));
  a = max(a, 1. - smoothstep(.10, .10 + f, d)); gl_FragColor = vec4(1., .42, .05, a * uA); }`,
  }));
  scene.add(schim, ring);

  // --- glijsporen: twee linten in een ringbuffer
  const spoorPos = new Float32Array(SPOOR * 8 * 3), spoorA = new Float32Array(SPOOR * 8), spoorT = new Float32Array(SPOOR).fill(-99), spoorGrond = new Uint8Array(SPOOR), spoorKant = new Float32Array(SPOOR * 8);
  const spoorGeo = new THREE.BufferGeometry(); let spoorN = 0, spoorZ = -99;
  {
    const idx = [];
    for (let i = 0; i < SPOOR; i++) for (let k = 0; k < 2; k++) { const a = i * 8 + k * 4, b = ((i + 1) % SPOOR) * 8 + k * 4; for (let j = 0; j < 3; j++) idx.push(a + j, a + j + 1, b + j, a + j + 1, b + j + 1, b + j); for (let j = 0; j < 4; j++) spoorKant[a + j] = j / 3; }
    spoorGeo.setAttribute('position', new THREE.BufferAttribute(spoorPos, 3).setUsage(THREE.DynamicDrawUsage));
    spoorGeo.setAttribute('aA', new THREE.BufferAttribute(spoorA, 1).setUsage(THREE.DynamicDrawUsage)); spoorGeo.setAttribute('aK', new THREE.BufferAttribute(spoorKant, 1)); spoorGeo.setIndex(idx);
  }
  const sporen = new THREE.Mesh(spoorGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide, uniforms: { uD: { value: new THREE.Color() }, uL: { value: new THREE.Color() } },
    vertexShader: 'attribute float aA, aK; varying float vA, vK; void main() { vA = aA; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vA, vK; uniform vec3 uD, uL; void main() { float g = smoothstep(.12, .35, vK) * (1. - smoothstep(.65, .88, vK)); gl_FragColor = vec4(mix(uL, uD, g), vA * mix(.22, .5, g) * smoothstep(0., .1, vK) * (1. - smoothstep(.9, 1., vK))); }',
  }));
  sporen.frustumCulled = false; scene.add(sporen);

  // --- deeltjes (sneeuw, ijssplinters, rook, confetti) in één puntenwolk
  const dP = new Float32Array(DEELTJES * 3), dV = new Float32Array(DEELTJES * 3), dK = new Float32Array(DEELTJES * 4), dM = new Float32Array(DEELTJES * 2), dL = new Float32Array(DEELTJES), dD = new Float32Array(DEELTJES), dZ = new Float32Array(DEELTJES), dG = new Float32Array(DEELTJES), dA = new Float32Array(DEELTJES);
  let dI = 0;
  const dGeo = new THREE.BufferGeometry(), dyn = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
  dGeo.setAttribute('position', dyn(dP, 3)); dGeo.setAttribute('aK', dyn(dK, 4)); dGeo.setAttribute('aM', dyn(dM, 2));
  const uSchaal = { value: 800 };
  const deeltjes = new THREE.Points(dGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uSchaal },
    vertexShader: 'attribute vec4 aK; attribute vec2 aM; varying vec4 vK; varying float vS; uniform float uSchaal; void main() { vK = aK; vS = aM.y; vec4 p = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(140., aM.x * uSchaal / max(.3, -p.z)); }',
    fragmentShader: `varying vec4 vK; varying float vS; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a;
  if (vS < 0.) { float d = length(q); a = exp(-d * d * 3.5) * (1. - smoothstep(.7, 1., d)); }
  else { float c = cos(vS), s = sin(vS); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); a = step(abs(q.x) * (1. + .5 * abs(sin(vS * 1.7))) + abs(q.y) * .45, .62); }
  if (a * vK.a < .01) discard; gl_FragColor = vec4(vK.rgb, a * vK.a); }`,
  }));
  deeltjes.frustumCulled = false; deeltjes.renderOrder = 5; scene.add(deeltjes);

  // --- vallende sneeuw: volledig in de shader, rond de camera
  const vlokGeo = new THREE.BufferGeometry();
  { const p = new Float32Array(520 * 3); for (let i = 0; i < p.length; i++) p[i] = ruis(i * 7.13 + 0.5, i * 3.7); let z = 9301; for (let i = 0; i < p.length; i++) { z = (z * 16807) % 2147483647; p[i] = z / 2147483647; } vlokGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); }
  const vlokken = new THREE.Points(vlokGeo, new THREE.ShaderMaterial({
    // uV = (grootte, zijwind, valsnelheid) per gebied: storm = groot en schuin, vonken = omhoog (SFEER.vlokMaat / vlokWind / vlokVal)
    transparent: true, depthWrite: false, uniforms: { uSchaal, uT: { value: 0 }, uK: { value: new THREE.Color('#ffffff') }, uCam: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: `uniform float uSchaal, uT; uniform vec3 uCam, uV; varying float vA;
void main() { vec3 maat = vec3(44., 20., 52.); vec3 p = position * maat + vec3(uT * 1.3 * uV.y + sin(uT * .9 + position.z * 40.) * .5, -uT * (1.1 + position.x) * uV.z, uT * .4); vec3 o = uCam + vec3(0., 2., -22.);
  p = mod(p - o, maat) - maat * .5 + o; vec4 q = viewMatrix * vec4(p, 1.); float d = -q.z; vA = smoothstep(2.5, 6., d) * (1. - smoothstep(28., 44., d)); gl_Position = projectionMatrix * q; gl_PointSize = max(1.5, (.035 + .045 * position.y) * uV.x * uSchaal / max(1., d)); }`,
    fragmentShader: 'varying float vA; uniform vec3 uK; void main() { float d = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(uK, vA * .75 * (1. - smoothstep(.3, 1., d))); }',
  }));
  vlokken.frustumCulled = false; vlokken.renderOrder = 6; scene.add(vlokken);

  // --- gloed van lampen
  const gloedMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSchaal, uG: { value: 1 } },
    vertexShader: 'attribute vec3 aK; attribute float aM; varying vec3 vK; varying float vF; uniform float uSchaal; void main() { vK = aK; vec4 p = viewMatrix * vec4(position, 1.); float d = -p.z; vF = exp(-d * d * .000045) * smoothstep(1., 4., d); p.xyz *= 1. - .35 / max(1., d); gl_Position = projectionMatrix * p; gl_PointSize = min(300., aM * uSchaal / max(1., d)); }',
    fragmentShader: 'varying vec3 vK; varying float vF; uniform float uG; void main() { float d = length(gl_PointCoord * 2. - 1.); float a = pow(max(0., 1. - d), 2.6) * .8 + (1. - smoothstep(0., .16, d)) * .5; gl_FragColor = vec4(vK * a * vF * uG, 1.); }',
  });
  const gloed = new THREE.Points(new THREE.BufferGeometry(), gloedMat); gloed.frustumCulled = false; gloed.renderOrder = 4; scene.add(gloed);
  let zwaai0 = 0;                      // eerste zwaailamp in de gloedbuffer

  // --- snelheidsstrepen, alleen langs de beeldrand
  const streepGeo = new THREE.BufferGeometry();
  { const p = [], idx = []; for (let i = 0; i < 46; i++) { const h = (i + 0.5 * ruis(i * 3.3, 1)) / 46 * 2 * PI, f = ruis(i * 5.7, 9); for (let j = 0; j < 4; j++) p.push(h, j & 1, (j >> 1) + 2 * floor(f * 100)); const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } streepGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); streepGeo.setIndex(idx); }
  const strepen = new THREE.Mesh(streepGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uS: { value: 0 } },
    vertexShader: `uniform float uT, uS; varying float vA; void main() { float f = floor(position.z / 2.) / 100., kant = mod(position.z, 2.) * 2. - 1.; float u = fract(f + uT * (1.1 + f)); float r = mix(.98, 1.55, u) + position.y * .30;
  float h = position.x + kant * .0035 * position.y; vA = uS * position.y * sin(u * 3.1416) * smoothstep(.95, 1.1, r); gl_Position = vec4(cos(h) * r, sin(h) * r, 0., 1.); }`,
    fragmentShader: 'varying float vA; void main() { gl_FragColor = vec4(1., 1., 1., vA * .42); }',
  }));
  strepen.frustumCulled = false; strepen.renderOrder = 9; scene.add(strepen);

  // --- elastiek aan de startpalen, sneeuwhoop bij verlies, sokkel in de winkel
  const koordGeo = (() => { const b = new Bouwer(); b.voeg(staaf(0.035, 0.035, 1, 8), { kleur: '#ff7a1a', cel: 'stof', ruw: 0.8 }); return b.klaar(); })();
  const koorden = [-1, 1].map(() => { const m = new THREE.Mesh(koordGeo, mat.ding); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; });
  const hoop = new THREE.Mesh((() => {
    const b = new Bouwer();
    b.voeg(rooster(16, 34, (u, v) => { const a = v * 2 * PI, r = 1.75 * (1 - u) * (0.85 + 0.35 * ruis(cos(a) * 2 + 5, sin(a) * 2 + 5)); return [cos(a) * r, 0.95 * Math.pow(sin(u * PI / 2), 1.3) * (0.8 + 0.4 * ruis(cos(a) * r * 2 + 9, sin(a) * r * 2 + 9)) - 0.12, sin(a) * r]; }, { dicht: true }), { kleur: '#f2f7fc', ruw: 0.95 });
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 1.2 + 0.9 * ruis(i, 3); b.voeg(new THREE.IcosahedronGeometry(0.1 + 0.13 * ruis(i, 8), 1), { pos: [cos(a) * r, 0.08, sin(a) * r], kleur: '#f2f7fc', ruw: 0.95 }); }
    return b.klaar();
  })(), mat.ding);
  hoop.castShadow = hoop.receiveShadow = true; scene.add(hoop);
  const sokkel = new THREE.Mesh((() => {
    const b = new Bouwer(); b.voeg(staaf(1.45, 1.6, 0.34, 48), { pos: [0, -0.18, 0], cel: 'ijs', ruw: 0.12, gloei: 0.12 }); b.voeg(staaf(1.57, 1.57, 0.03, 48), { pos: [0, -0.005, 0], cel: 'ijs', kleur: '#f4fbff', ruw: 0.25, gloei: 0.18, uv: [1, 1] });
    b.voeg(new THREE.TorusGeometry(1.66, 0.045, 10, 64), { pos: [0, -0.02, 0], rot: [PI / 2, 0, 0], kleur: '#ff7a1a', ruw: 0.4, gloei: 0.4 });
    for (let i = 0; i < 12; i++) b.voeg(blok(0.09, 0.22, 0.06, 0.02, 1), { pos: [cos(i * PI / 6) * 1.7, -0.19, sin(i * PI / 6) * 1.7], rot: [0, -i * PI / 6 + PI / 2, 0], cel: 'metaal', ruw: 0.3, metaal: 0.9 });
    return b.klaar();
  })(), mat.ding);
  sokkel.receiveShadow = true; scene.add(sokkel);
  // --- sneeuwbal: vliegt van de rijder naar het dier (stand uit state.bal.u)
  const bal = new THREE.Mesh((() => { const b = new Bouwer(); b.voeg(new THREE.IcosahedronGeometry(0.3, 2), { kleur: '#f6faff', ruw: 0.9, gloei: 0.3 }); return b.klaar(); })(), mat.ding);
  bal.castShadow = true; bal.visible = false; scene.add(bal);

  // --- toestand
  let w = null, level = null, sfeer = null, gebiedNu = -1, rustig = false, tijd = 0, kaartT = 0, cam = nieuweCamera(), oudeStatus = '', oudeX = 0, oudeH = 0;
  let hang = 0, gier = 0, stamp = 0, veer = 0, veerV = 0, hurk = 0, armen = 0, sta = 0, saltoHoek = 0, wiebel = 0, terug = 0, startOff = 0, koordT = 9, valT = -1, valZ = 0, valX = 0, vaart = 0, rookT = 0, confT = 0, feest = false, onrust = 0, inKloof = false;
  let routeNu = 0, bordRoute = 0, verjaagd = null, werp = 0, balO = null;   // route en weggejaagde dieren uit de spelstand; route waarvoor de portalen nu staan; werpbeweging; doel van de sneeuwbal
  const gevlucht = new Map(), geplukt = new Set(), NUL = new THREE.Matrix4().makeScale(0, 0, 0);   // dier-id -> {t, x, kant}; geplukte munten
  const mijn = o => !o.route || o.route === routeNu;         // staat op de eigen route (of op de gewone baan)
  const open = (o, l) => +(o.s ? o.s === l : o.soort === 'kloof' ? o.brug === l : o.lijn !== undefined ? o.lijn === l : !o.lijnen.includes(l));   // is lijn l vrij bij dit object (kloof: de bruglijn)
  const geraakt = new Map(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), OP = new THREE.Vector3(0, 1, 0), kl = new THREE.Color();
  const zonR = new THREE.Vector3(), zonX = new THREE.Vector3(), zonY = new THREE.Vector3();
  let kwal = 0, somT = 0, somN = 0, beeldtijd = 0, vorigeKlok = 0, breed = 0, hoog = 0, wachtMeet = 0;
  const sBuf = new THREE.Color();
  // Tablets beginnen een trede zuiniger; de trede waarop het vorige keer goed liep wordt onthouden (en steeds één beter geprobeerd).
  const RATIO = [1.75, 1.4, 1.2, 1], ZONDER_SCHADUW = 4, BEWAAR = 'ijsvonk.beeld';
  let vuil = true; new ResizeObserver(() => { vuil = true; }).observe(canvas);
  kwal = navigator.maxTouchPoints > 1 ? 1 : 0;
  try { kwal = Math.min(ZONDER_SCHADUW, max(kwal, (+localStorage.getItem(BEWAAR) || 0) - 1)); } catch { /* dan de standaard */ }

  function zetSfeer(g) {
    if (g === gebiedNu) return;
    gebiedNu = g; sfeer = SFEER[g];
    lucht.zet(sfeer);
    if (!omgeving[g]) {                // omgevingslicht en spiegeling uit de eigen lucht
      const s = new THREE.Scene(); achter.remove(lucht.bol); s.add(lucht.bol); lucht.u.uLin.value = 1;
      omgeving[g] = pmrem.fromScene(s, 0.015, 0.1, 1000).texture; lucht.u.uLin.value = 0; achter.add(lucht.bol);
    }
    scene.environment = omgeving[g];
    for (const m of [mat.grond, mat.steen, mat.stof, mat.ding, mat.dingVer, mat.boom]) m.envMapIntensity = sfeer.omg;
    mat.ijs.envMapIntensity = mat.ijsDubbel.envMapIntensity = sfeer.omg * 1.4;
    scene.fog.color.set(sfeer.kim); scene.fog.density = sfeer.mist;
    hemel.color.set(sfeer.hemelK); hemel.groundColor.set(sfeer.grondK); hemel.intensity = sfeer.hemi;
    zon.color.set(sfeer.zonK); zon.intensity = sfeer.zonS; renderer.toneMappingExposure = sfeer.belicht;
    zonR.set(...sfeer.zon).normalize(); zonX.crossVectors(OP, zonR).normalize(); zonY.crossVectors(zonR, zonX);
    U.uRots1.value.set(sfeer.rots1); U.uRots2.value.set(sfeer.rots2); U.uIjsig.value = sfeer.ijsig; U.uSneeuw.value.set(sfeer.sneeuw); U.uZonKleur.value.set(sfeer.zonK);
    const ruw = k => parseInt(k.slice(1), 16), land = landVan(g);
    U.uMistKleur.value.setHex(ruw(sfeer.kim), THREE.LinearSRGBColorSpace); U.uMist.value = sfeer.ver; U.uGloed.value = sfeer.gloei;
    U.uNevel.value.set(sfeer.bergSchaduw).lerp(kl.set('#e4f4ff'), 0.4);   // nevel in een kloof: de schaduwkleur van het gebied, bleker
    gloedMat.uniforms.uG.value = sfeer.lamp; vlokken.material.uniforms.uK.value.set(sfeer.vlok); vlokken.material.uniforms.uV.value.set(sfeer.vlokMaat ?? 1, sfeer.vlokWind ?? 1, sfeer.vlokVal ?? 1);
    sporen.material.uniforms.uD.value.setHex(ruw(sfeer.spoor[0]), THREE.LinearSRGBColorSpace); sporen.material.uniforms.uL.value.setHex(ruw(sfeer.spoor[1]), THREE.LinearSRGBColorSpace);
    sBuf.setHex(ruw(sfeer.stuif), THREE.LinearSRGBColorSpace);
    // bergen per gebied (eigen kleuren), het baken per landschap (vorm; de kleur komt uit het licht)
    bergen.forEach(b => { if (b) b.visible = false; }); bakens.forEach(b => { if (b) b.visible = false; });
    if (!bergen[g]) achter.add(bergen[g] = maakBergen(g));
    if (!bakens[land]) achter.add(bakens[land] = maakBaken(land));
    bergen[g].visible = bakens[land].visible = true;
  }
  function ruimOp() {
    if (!w) return;
    scene.remove(w.groep);
    w.terrein.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const s of w.strooi) s.mesh.dispose();
    for (const g of w.eigen) g.dispose();
    gloed.geometry.dispose(); w = null;
  }
  function herstel() {                 // zelfde baan opnieuw: alleen de losse toestand terugzetten
    cam = nieuweCamera(); oudeX = oudeH = hang = gier = stamp = veer = veerV = hurk = armen = sta = saltoHoek = wiebel = terug = startOff = vaart = onrust = confT = 0; koordT = 9; valT = -1; feest = inKloof = false;
    spoorT.fill(-99); spoorA.fill(0); spoorGeo.attributes.aA.needsUpdate = true; spoorZ = -99; dL.fill(0); geraakt.clear(); gevlucht.clear(); geplukt.clear(); verjaagd = null; werp = 0; camZ = Infinity; balO = null; bal.visible = false; schudHindernissen(0);
  }
  // Een racebaan is vijf keer zo lang als een gewone. Decor dat per baan één geheel is, zou steeds helemaal getekend worden
  // (15.000 driehoeken, over het budget). Verdeel het in blokken van 80 m (zelfde buffers, eigen index); teken() toont alleen
  // de blokken binnen 230 m, daarachter staat de mist al dicht.
  function verdeel(wereld) {
    const lang = [], uit = [], punt = new THREE.Vector3();
    wereld.groep.updateMatrixWorld(true);
    wereld.groep.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.z || !o.geometry.index || Array.isArray(o.material)) return;
      o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox;
      if (max(b.max.x - b.min.x, b.max.z - b.min.z) > 400) lang.push(o);
    });
    for (const o of lang) {
      const g = o.geometry, p = g.attributes.position, ix = g.index.array, cellen = new Map();
      for (let i = 0; i < ix.length; i += 3) {
        const k = floor(p.getX(ix[i]) / 80) + ',' + floor(p.getZ(ix[i]) / 80);
        if (!cellen.has(k)) cellen.set(k, []);
        cellen.get(k).push(ix[i], ix[i + 1], ix[i + 2]);
      }
      for (const lijst of cellen.values()) {
        const d = new THREE.BufferGeometry(), bol = new THREE.Box3();
        for (const naam of Object.keys(g.attributes)) d.setAttribute(naam, g.attributes[naam]);
        d.setIndex(lijst);
        for (const i of lijst) bol.expandByPoint(punt.fromBufferAttribute(p, i));
        d.boundingSphere = bol.getBoundingSphere(new THREE.Sphere());
        const m = new THREE.Mesh(d, o.material);
        m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
        m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder;
        m.userData.bol = d.boundingSphere.clone().applyMatrix4(o.matrixWorld);
        o.parent.add(m); wereld.eigen.push(d); uit.push(m);
      }
      o.parent.remove(o); wereld.eigen.push(g);
    }
    return uit;
  }
  function zetLevel(nieuw) {
    if (level !== nieuw || !w) {
      ruimOp(); level = nieuw; zetSfeer(level.g); w = maakWereld(level); if (level.race) w.blokken80 = verdeel(w); scene.add(w.groep); bordRoute = 0;
      // schaduw alleen tussen twee ritten uitzetten: alle shaders worden dan opnieuw gebouwd
      if (kwal >= ZONDER_SCHADUW && zon.castShadow) { zon.castShadow = false; zon.shadow.map?.dispose(); zon.shadow.map = null; }
      const n = w.lampen.length, tot = n + w.wagens.length, p = new Float32Array(tot * 3), k = new Float32Array(tot * 3), m = new Float32Array(tot);
      w.lampen.forEach((l, i) => { p.set([l.x, l.y, l.z], i * 3); kl.set(l.kleur).toArray(k, i * 3); m[i] = l.maat; });
      for (let i = n; i < tot; i++) { kl.set('#ff9a20').toArray(k, i * 3); m[i] = 2.4; }
      zwaai0 = n; const g = gloed.geometry = new THREE.BufferGeometry();
      g.setAttribute('position', dyn(p, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k, 3)); g.setAttribute('aM', dyn(m, 1));
      U.uFinish.value = level.lengte; wachtMeet = 1.5;
      renderer.compile(scene, camera);   // nu, niet halverwege de rit
    }
    herstel();
  }
  function zetSlee(id) {
    if (id === sleeId) return;
    const s = SLEEEN.find(q => q.id === id) || SLEEEN[0];
    if (!sleeen.has(s.id)) sleeen.set(s.id, maakSlee(s));
    if (slee) sleeHouder.remove(slee);
    slee = sleeen.get(s.id); sleeHouder.add(slee); sleeId = id;
  }

  // --- deeltjes
  function deel(x, y, z, vx, vy, vz, leven, maat, kleur, a, soort, draai = soort.draai) {
    const i = dI = (dI + 1) % DEELTJES;
    dP[i * 3] = x; dP[i * 3 + 1] = y; dP[i * 3 + 2] = z; dV[i * 3] = vx; dV[i * 3 + 1] = vy; dV[i * 3 + 2] = vz;
    dK[i * 4] = kleur.r; dK[i * 4 + 1] = kleur.g; dK[i * 4 + 2] = kleur.b; dA[i] = a; dM[i * 2] = maat; dM[i * 2 + 1] = draai; dL[i] = dD[i] = leven; dZ[i] = soort.zwaarte; dG[i] = soort.groei;
  }
  const SPUIT = { zwaarte: 7, groei: 0.35, draai: -1 }, ROOK = { zwaarte: -0.5, groei: 0.7, draai: -1 }, SPLINTER = { zwaarte: 9, groei: 0, draai: 1 }, SNIPPER = { zwaarte: 4, groei: 0, draai: 2 }, MUNT = { zwaarte: 3, groei: -0.05, draai: 3 };
  const IJS = new THREE.Color().setHex(0xbfe9ff, THREE.LinearSRGBColorSpace), GRIJS = new THREE.Color().setHex(0xc9d3de, THREE.LinearSRGBColorSpace), GOUD = new THREE.Color().setHex(0xffc83a, THREE.LinearSRGBColorSpace);
  const FEEST = [0xff5a1f, 0xffd23c, 0x2f8bff, 0xffffff, 0x37d27a, 0xff4f86].map(h => new THREE.Color().setHex(h, THREE.LinearSRGBColorSpace));
  const w2 = (a) => (Math.random() - 0.5) * 2 * a;   // alleen beeld; de simulatie gebruikt dit niet
  // Sneeuwspuit op plek (z, x), kant -1/+1 of 0 = beide; blijft laag en achter de slee.
  function spuit(z, x, kant, n, kracht, meeV) {
    for (let i = 0; i < n; i++) {
      const k = kant || (i % 2 ? 1 : -1); w.pad.punt(z - 0.2 - Math.random() * 1.1, x + k * (0.3 + Math.random() * 0.2), 0.14, v1); w.pad.punt(z + 1, x, 0, v2); w.pad.punt(z, x, 0, v3); v2.sub(v3);
      const f = meeV * (0.45 + Math.random() * 0.3), zij = k * kracht * (0.5 + Math.random());
      deel(v1.x, v1.y, v1.z, v2.x * f + zij, v2.y * f + kracht * (0.2 + Math.random() * 0.75), v2.z * f, 0.3 + Math.random() * 0.4, 0.05 + Math.random() * Math.random() * 0.22, sBuf, 0.62, SPUIT);
    }
  }
  function barst(z, x, h, n, kracht, kleur, opt, maat, leven) {
    w.pad.punt(z, x, h, v1);
    for (let i = 0; i < n; i++) deel(v1.x + w2(0.6), v1.y + w2(0.3), v1.z + w2(0.4), w2(kracht), kracht * (0.3 + Math.random() * 0.8), w2(kracht) * 0.7, leven * (0.6 + Math.random() * 0.7), maat * (0.6 + Math.random() * 0.8), kleur, 1, opt, Math.random() * 6);
  }
  function plof(z, x, h, n, kracht) {   // zachte sneeuwwolk
    w.pad.punt(z, x, h, v1);
    for (let i = 0; i < n; i++) deel(v1.x + w2(0.5), v1.y + w2(0.4), v1.z + w2(0.5), w2(kracht), kracht * (0.2 + Math.random() * 0.9), w2(kracht), 0.35 + Math.random() * 0.45, 0.12 + Math.random() * 0.3, sBuf, 0.8, SPUIT);
  }
  function werkDeeltjes(dt) {
    for (let i = 0; i < DEELTJES; i++) {
      if (dL[i] <= 0) { dK[i * 4 + 3] = 0; dM[i * 2] = 0; continue; }
      dL[i] -= dt; const rem = exp(-dt * (dZ[i] < 2 ? 1.6 : 0.8));
      dV[i * 3 + 1] -= dZ[i] * dt; dV[i * 3] *= rem; dV[i * 3 + 1] *= rem; dV[i * 3 + 2] *= rem;
      dP[i * 3] += dV[i * 3] * dt; dP[i * 3 + 1] += dV[i * 3 + 1] * dt; dP[i * 3 + 2] += dV[i * 3 + 2] * dt;
      dM[i * 2] = max(0, dM[i * 2] + dG[i] * dt); if (dM[i * 2 + 1] >= 0) dM[i * 2 + 1] += dt * 7;
      dK[i * 4 + 3] = dA[i] * klem(dL[i] / dD[i] * 1.6);
    }
    dGeo.attributes.position.needsUpdate = dGeo.attributes.aK.needsUpdate = dGeo.attributes.aM.needsUpdate = true;
  }

  function event(e) {
    if (!w) return;
    const { type, z, x } = e, v = level.b;
    if (type === 'vertrek') { koordT = 0; startOff = terug * TREK; terug = 0; hurk = 1; for (const k of [-1, 0, 1]) spuit(-0.8, k * 0.5, k, 30, 4.5, v * 0.5); barst(0.6, 0, 0.6, 18, 5, IJS, SPLINTER, 0.2, 0.7); veerV = -3; }
    else if (type === 'stuur') hurk = max(hurk, 0.3);
    else if (type === 'sprong') { hurk = 1; spuit(z, x, 0, 12, 1.6, v * 0.5); }
    else if (type === 'landing') { veer = -0.1; veerV = -1.6; hurk = 1; spuit(z, x, 0, 54, 3, v * 0.8); }
    else if (type === 'schansvlucht') { hurk = 0.9; spuit(z - 0.6, x, 0, 16, 2, v * 0.4); }
    else if (type === 'saltostart') saltoHoek = 0.001;
    else if (type === 'salto') { armen = 1; barst(z + 1.5, x, 2.5, 14, 2.6, GOUD, MUNT, 0.16, 0.6); }
    else if (type === 'turbo') { hurk = 1; spuit(z, x, 0, 30, 3, v * 0.3); barst(z, x, 0.4, 16, 3, GOUD, MUNT, 0.16, 0.6); }
    else if (type === 'wiebel') wiebel = 1;
    else if (type === 'munt') barst(z, x, 1, 12, 2.6, GOUD, MUNT, 0.16, 0.6);
    else if (type === 'pluk') { geplukt.add(e.id); barst(z + 0.6, x, MUNT_H, 14, 2.8, GOUD, MUNT, 0.17, 0.6); }
    else if (type === 'worp') { werp = 1; hurk = max(hurk, 0.35); balO = level.objecten.find(q => q.id === e.id) || null; }
    else if (type === 'raak') {        // het dier springt op en rent van de piste af, weg van de slee
      const o = level.objecten.find(q => q.id === e.id); if (!o) return;
      const dx = wagenX(o, tNu), ax = w.mid(o) + dx;
      gevlucht.set(o.id, { t: 0, x: ax, kant: abs(ax - x) > 0.6 ? Math.sign(ax - x) : dx < 0 ? -1 : 1 });
      plof(o.z, ax, 0.7, 30, 3.4);
    } else if (type === 'splits') spuit(z, x, 0, 10, 2, v * 0.4);
    else if (type === 'schade') {
      if (e.id !== undefined) geraakt.set(e.id, 0);
      wiebel = 1; const o = level.objecten.find(q => q.id === e.id);
      barst(z, x, 0.6, o?.soort === 'blok' ? 46 : o?.dier ? 6 : 26, 4.2, IJS, SPLINTER, 0.24, 0.75); spuit(z, x, 0, 14, 2.6, v * 0.5);
    } else if (type === 'winst') { feest = true; confT = 0; }
    else if (type === 'val') { inKloof = true; barst(z, x, 0.3, 18, 3.2, IJS, SPLINTER, 0.2, 0.7); }   // in een kloof: kantelen en wegzakken (tekenSlee), geen sneeuwhoop
    else if (type === 'verlies' && !inKloof) {
      valT = 0; valZ = z + v * 0.46; valX = x; spuit(z, x, 0, 26, 3.4, v * 0.6);
      // naast de schans van een doodlopende route: de sneeuwhoop ligt vóór de wand, en de camera blijft erachter staan
      for (const sp of level.splitsingen ?? []) if (sp.dood && sp.dood === routeNu && z > sp.zK && z < sp.zD + 6) { valZ = min(valZ, sp.zD + 4.4); camZ = valZ + 1.5; }
        // in het midden gebleven op een keuzepunt: de hoop ligt tegen de eerste spar van het bos, en de camera blijft erachter staan
        else if (!routeNu && abs(z - sp.zK) < 3) { valZ = min(valZ, neusZ(level, sp) - 0.9); camZ = valZ + 1.5; }
    }
  }

  // --- hindernissen: rijdende wagens, wielen, geraakte bomen en blokken
  function schudHindernissen(t, dt = 0) {
    const { lagen, wagens, balken, blokken, munten, pad } = w, alles = !dt;   // alles: na een herstart ook wat buiten beeld is
    for (const [id, s] of geraakt) geraakt.set(id, s + dt);
    for (const s of gevlucht.values()) s.t += dt;
    if (lagen.wagen) for (let i = 0; i < wagens.length; i++) {
      const o = wagens[i], x = w.mid(o) + wagenX(o, t), r = geraakt.get(o.id), tril = r === undefined ? 0 : 0.09 * exp(-r * 5) * sin(r * 45);
      pad.matrix(o.z, x, 0.02, m1); if (tril) m1.multiply(m2.makeRotationZ(tril)); lagen.wagen.zet(i, m1);
      for (let k = 0; k < 4; k++) { m2.makeRotationZ(-x / 0.3).setPosition(k & 1 ? 0.62 : -0.62, 0.4, k & 2 ? 0.6 : -0.6); lagen.wiel.zet(i * 4 + k, m3.multiplyMatrices(m1, m2)); }
      const g = gloed.geometry.attributes, j = zwaai0 + i; v1.set(0.45, 2.85, 0.3).applyMatrix4(m1); g.position.setXYZ(j, v1.x, v1.y, v1.z); g.aM.setX(j, rustig ? 2 : 1 + 2.6 * Math.pow(max(0, sin(t * 6 + i)), 3)); g.position.needsUpdate = g.aM.needsUpdate = true;
    }
    for (const { strooi: q, dier } of w.dieren) for (let i = alles ? 0 : max(0, q.i0 - 2); i < (alles ? q.n : min(q.n, q.i1 + 2)); i++) zetDier(q, i, dier, t);
    if (lagen.munt) for (let q = lagen.munt, i = alles ? 0 : max(0, q.i0); i < (alles ? q.n : q.i1); i++) {   // losse munten draaien; geplukt = weg
      const o = munten[i];
      if (geplukt.has(o.id)) { q.zet(i, NUL); continue; }
      pad.matrix(o.z, w.mid(o) + o.lijn * I.lijn, MUNT_H + (rustig ? 0 : 0.07 * sin(tijd * 4 + o.id)), m1); q.zet(i, m1.multiply(m2.makeRotationY(tijd * (rustig ? 1.2 : 3.4) + o.id)));
    }
    if (lagen.balk) for (let i = 0; i < balken.length; i++) {    // geraakte boom zwaait open
      const r = geraakt.get(balken[i].id); if (r === undefined && dt) continue;
      pad.matrix(balken[i].z, w.mid(balken[i]), 0, m1); if (r !== undefined) { const h = 1.35 * (1 - exp(-r * 7) * cos(r * 9)); m1.multiply(m2.makeTranslation(-4.8, 0, 0)).multiply(m2.makeRotationY(h)).multiply(m2.makeTranslation(4.8, 0, 0)); }
      lagen.balk.zet(i, m1);
    }
    if (lagen.blok) for (let i = 0; i < blokken.length; i++) {
      const { o, l } = blokken[i], r = geraakt.get(o.id); if (r === undefined && dt) continue;
      const x = w.mid(o) + l * I.lijn;
      pad.matrix(o.z, x, 0, m1); if (r !== undefined && abs(raakX(o.id) - x) < 1.6) m1.multiply(m2.makeScale(1 + 0.2 * min(1, r * 6), max(0.12, 1 - r * 7), 1 + 0.2 * min(1, r * 6)));
      lagen.blok.zet(i, m1);
    }
  }
  // Dier in zijn looprichting; aan het eind van de ronde draait het via de speler om. Geraakt: het springt op en draait een rondje.
  const mD = new THREE.Matrix4(), eD = new THREE.Euler();
  function zetDier(q, i, dier, t) {
    const { o, d, heup } = q.items[i], fase = 2 * PI * t / o.P, r = geraakt.get(o.id), u = r === undefined ? 1 : min(1, r / 0.8);
    const vl = gevlucht.get(o.id), weg = vl ? vl.t : 0;
    if (vl ? weg > 1.4 : verjaagd?.has(o.id)) { q.zet(i, NUL); return; }   // weggejaagd: uit beeld
    const snel = vl ? vl.kant : sin(fase);                    // op de vlucht: voluit naar de kant
    const stap = (vl ? tijd * 1.6 : t) * (dier === 'rendier' ? 13 : dier === 'ijsbeer' ? 8 : 11) + d[1] * 2, loop = min(1, abs(snel) * 1.8);
    let hop = 0, kantel = 0, duik = 0;
    if (dier === 'pinguin') { kantel = sin(stap) * 0.17 * loop; hop = abs(cos(stap)) * 0.05 * loop; }
    else if (dier === 'zeehond') { hop = abs(sin(stap * 0.5)) * 0.13 * loop; duik = cos(stap) * 0.09 * loop; }
    else if (dier === 'rendier') { hop = abs(sin(stap)) * 0.12 * loop; duik = cos(stap) * 0.05 * loop; }
    else hop = abs(sin(stap)) * 0.05 * loop;
    hop += 1.7 * sin(u * PI) + (vl ? 1.2 * sin(min(1, weg / 0.4) * PI) : 0);
    const ren = max(0, weg - 0.15), maat = d[2] * (1 - glad(1.05, 1.4, weg));
    w.pad.matrix(o.z - d[1] + ren * 5, (vl ? vl.x + vl.kant * ren * (9 + abs(d[1]) * 2) : w.mid(o) + wagenX(o, t)) + d[0], hop, m1);
    m1.multiply(mD.makeRotationFromEuler(eD.set(duik, (vl ? vl.kant * 1.25 : o.s * Math.tanh(snel * 3) * PI / 2) + 2 * PI * u, kantel, 'YXZ')));
    m1.multiply(mD.makeScale(maat, maat, maat));
    if (heup) m1.multiply(mD.makeTranslation(heup[0], heup[1], heup[2])).multiply(m2.makeRotationX(sin(stap + heup[3]) * (dier === 'rendier' ? 0.65 : 0.42) * loop));
    q.zet(i, m1);
  }
  const raakX = () => oudeX;
  // Portalen met pijlen en kruisen staan er alleen voor de eigen route (of de gewone baan); vóór de keuze voor beide routes.
  function toonWijzers() {
    if (bordRoute === routeNu) return; bordRoute = routeNu;
    for (const s of w.wijzers) { if (!s.rust) s.rust = s.bron.slice(); for (let i = 0; i < s.n; i++) { const r = s.items[i].route; s.zet(i, r && routeNu && r !== routeNu ? NUL : m1.fromArray(s.rust, i * 16)); } }
  }
  // Boven een gat in de piste (niet op de brug): daar ligt geen schaduw en geen spoor.
  const bovenKloof = (z, x) => { for (const k of w.kloven) if (z > k.z0 && z < k.z1 && (!k.route || k.route === routeNu) && !(k.brug !== undefined && abs(x - k.route * w.pad.uitwijk(z) - k.brug * I.lijn) < I.smal + 0.1)) return true; return false; };

  function tekenWegwijzers(z, v) {
    const s = U.uStrook.value.set(-99, -99, -99, -99), p = U.uPijl.value.set(-99, -99, -99, -99); let a = 0, b = 0;
    U.uRoute.value = routeNu;
    // streep op de sneeuw waar je moet springen: voor een boom over de piste, en voor een sprongkloof vanaf de afzet tot de rand
    for (const o of w.spring) if (o.z > z - 3 && a < 2 && mijn(o)) { const k = o.soort === 'kloof', van = k ? o.z - afzet(level, o) : o.z - 0.8 * v, tot = k ? o.z - 0.4 : o.z - 0.2 * v; if (a++) { s.z = van; s.w = tot; } else { s.x = van; s.y = tot; } }
    for (const o of w.stuur) if (o.z > z - 3 && b < 2 && mijn(o) && !verjaagd?.has(o.id)) {
      let van = o.z - 1.7 * v; for (const q of level.objecten) if (q.z < o.z && mijn(q)) van = max(van, q.z + (q.soort === 'schans' ? 1.75 * v : 2));   // vanaf het vorige object op de eigen route
      const L = b ? U.uLijnB.value : U.uLijnA.value, tot = o.z - (o.soort === 'schans' ? I.schansAanloop + 0.5 : 2);   // smalle schans: pijlen tot de aanloop
      L.set(open(o, -1), open(o, 0), open(o, 1));
      if (b++) { p.z = van; p.w = tot; } else { p.x = van; p.y = tot; }
    }
  }

  function koord(i, ax, ay, az, bx, by, bz) {
    const m = koorden[i]; v1.set(ax, ay, az); v2.set(bx, by, bz).sub(v1); const l = v2.length();
    m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(OP, v2.divideScalar(l)); m.position.copy(v1).addScaledVector(v2, l / 2);
  }

  function tekenSlee(s, dt, trek) {
    const inRit = s.status !== 'start', demp = (tau) => 1 - exp(-dt / tau);
    terug += ((inRit ? 0 : trek) - terug) * demp(0.05); startOff *= exp(-dt / 0.12);
    const zz = s.z - (inRit ? startOff : terug * TREK), vx = dt > 0 ? (s.x - oudeX) / dt : 0, vh = dt > 0 ? (s.h - oudeH) / dt : 0;
    const lucht1 = !!s.lucht, zak = s.val ? Math.sqrt(klem(-s.h / I.valDiepte)) : 0, val = valT >= 0 || !!s.val;   // zak 0..1: zover is de slee in een kloof weggezakt
    vaart += ((inRit && !s.einde ? 1 : inRit ? 0.3 : 0) - vaart) * demp(0.3);
    if (dt > 0) {
      const bocht = lucht1 ? 0 : klem(middellijn(level, max(0, s.z), LIJN).kromming * s.v * s.v * 0.025, -0.2, 0.2);   // in de bocht hangen
      hang += (klem(klem(vx / 10, -1, 1) * 0.244 + bocht, -0.32, 0.32) - hang) * demp(0.07); gier += (klem(vx / 10, -1, 1) * 0.2 - gier) * demp(0.06);
      const helt = lucht1 || s.h > 0.01 ? klem(Math.atan2(vh, max(6, s.v || 10)), -0.42, 0.42) * (lucht1 ? 0.75 : 1) : 0; stamp += (helt - stamp) * demp(0.06);
      const k = 1 / 0.18; veerV += (-veer * (k * k * 9) - veerV * k * 3.4) * min(dt, 0.02); veer = klem(veer + veerV * min(dt, 0.02), -0.14, 0.08);
      hurk += ((lucht1 ? 0.25 : 0) - hurk) * demp(0.13); wiebel *= exp(-dt * 3.2); onrust += ((val ? 1 : wiebel) - onrust) * demp(0.1);
      const omhoog = s.einde === 'winst' ? 1 : s.salto || saltoHoek > 0 ? 1 : 0; armen += (omhoog - armen) * demp(omhoog ? 0.09 : 0.16); sta += ((s.einde === 'winst' ? 0.35 : 0) - sta) * demp(0.2);
      if (s.salto) { const u = s.salto.u; saltoHoek = 2 * PI * mix(u, u * u * (3 - 2 * u), 0.6); } else if (saltoHoek > 0) { saltoHoek += dt * 22; if (saltoHoek >= 2 * PI) saltoHoek = 0; }
    }
    const pad = w.pad;
    figuur.visible = true;
    pad.matrix(zz, s.x, s.h, m1); m1.decompose(figuur.position, figuur.quaternion, figuur.scale);
    const wb = wiebel * sin(tijd * 26) * 0.16;
    kantel.rotation.set(stamp + saltoHoek, -gier, -hang * 0.85 + wb, 'YXZ');
    const dr = saltoHoek ? 0.75 * (1 - cos(saltoHoek)) * 0.5 + 0.25 * abs(sin(saltoHoek)) : 0; kantel.position.set(0, dr + (saltoHoek ? 0 : 0.0), saltoHoek ? sin(saltoHoek) * -0.4 : 0);
    slee.userData.chassis.position.y = veer; rijder.groep.position.set(0, veer * 1.25, 0); rijder.groep.rotation.set(0, 0, 0); sleeHouder.position.set(0, 0, 0); sleeHouder.rotation.set(0, 0, 0);
    werp = max(0, werp - dt / 0.45);
    const h = POSE; h.werp = werp; h.hang = hang * 0.75 + wb * 0.6; h.hurk = klem(hurk); h.armen = armen; h.terug = terug; h.sta = sta; h.tijd = tijd; h.onrust = onrust; h.kijk = gier * -1.1; h.vaart = vaart;
    hoop.visible = false;
    if (s.val) {                       // in een kloof: de neus duikt, de slee rolt opzij en zakt weg (s.h is hier negatief); armen in de lucht
      kantel.rotation.set(-1.05 * zak, -gier + 0.5 * zak, -hang * 0.85 + wb + 0.6 * zak * (s.val.id % 2 ? 1 : -1), 'YXZ'); h.armen = max(armen, zak); h.hurk = 0; h.vaart = 0;
    } else if (val) {                  // tuimelen en in de sneeuwhoop belanden
      valT += dt; const u = klem(valT / 0.75), z0 = mix(min(s.z, valZ), valZ, glad(0.4, 1, u)), boog = sin(u * PI) * 0.9;
      pad.matrix(z0, valX, w.H(z0, valX), m1); m1.decompose(figuur.position, figuur.quaternion, figuur.scale); kantel.rotation.set(0, 0, 0); kantel.position.set(0, 0, 0);   // w.H: naast de piste ligt de sneeuw hoger
      const e = 1 - (1 - u) * (1 - u);
      sleeHouder.position.set(1.25 * e, boog * 0.6 + 0.42 * e, -0.5 * e); sleeHouder.rotation.set(-0.5 * e, e * (2 * PI + 0.7), 1.25 * e, 'YXZ');
      rijder.groep.position.set(-0.25 * e, boog + 0.12 * e, -0.1 * e); rijder.groep.rotation.set(-2 * PI * e + 0.12 * e, 0.35 * e, 0.12 * e * sin(tijd * 5)); h.armen = e * 0.9; h.sta = 0; h.hurk = 0; h.kijk = 0.5 * sin(tijd * 3) * e; h.vaart = 0;
      hoop.visible = true; pad.matrix(valZ, valX - 0.2, w.H(valZ, valX - 0.2), m2); m2.decompose(hoop.position, hoop.quaternion, hoop.scale); hoop.scale.setScalar(glad(0.35, 0.95, u) * 1.02 + 0.001);
      if (u > 0.5 && u < 0.62) spuit(valZ, valX, 0, 7, 3, 1);
    }
    rijder.houding(h);

    // schaduw blijft op de piste; boven de kloof alleen de landingsring
    const over = s.lucht?.over || 0;   // vlucht naar de andere route: onder de slee ligt bos, de ring ligt op de landingsplek
    const boven = bovenKloof(zz, s.x) || !!over; schim.visible = !boven && !val; ring.visible = false;
    if (schim.visible) { pad.matrix(zz, s.x, 0.02 + (lucht1 ? 0 : s.h), m2); m2.decompose(schim.position, schim.quaternion, schim.scale); const f = klem(s.h / 4), r = lucht1 ? 1 + f * 0.7 : 1; if (!lucht1 && s.h > 0.01) schim.rotateX(Math.atan2(I.schansLip, I.schansAanloop)); schim.scale.set(1.25 * r, 1, 2.5 * r); schim.material.uniforms.uS.value = lucht1 ? mix(0.5, 0.26, f) : 0.5; schim.material.uniforms.uZ.value = lucht1 ? 0.4 + 0.6 * f : 0; }
    if (s.lucht?.soort === 'schans') {
      const u = s.lucht.u, zl = s.z + (1 - u) * I.schansDuur * s.v, xl = over ? s.x - over * ((1 - 2 * u * u * (3 - 2 * u)) * pad.uitwijk(s.z) + pad.uitwijk(zl)) : s.x;
      ring.visible = true; pad.matrix(zl, xl, 0.04, m2); m2.decompose(ring.position, ring.quaternion, ring.scale); ring.scale.set(2.3, 1, 3.2); ring.material.uniforms.uT.value = rustig ? 0.5 : 0.5 + 0.5 * sin(tijd * 9); ring.material.uniforms.uA.value = klem(s.lucht.u * 6) * 0.9;
    }
    // sneeuwbal: boogje van de hand naar het dier, met een sliert sneeuw
    const B = s.bal; bal.visible = !!B && !val;
    if (bal.visible) {
      if (balO?.id !== B.id) balO = level.objecten.find(q => q.id === B.id) || null;
      pad.punt(zz + 0.4, s.x + 0.3, s.h + 1.45, v2);
      if (balO) pad.punt(balO.z, w.mid(balO) + wagenX(balO, s.t), 0.75, v3); else pad.punt(zz + 14, s.x, 0.75, v3);
      const ver = v2.distanceTo(v3); bal.position.lerpVectors(v2, v3, B.u); bal.position.y += (0.5 + 0.05 * ver) * sin(B.u * PI); bal.rotation.x = tijd * 20;
      if (dt > 0) deel(bal.position.x + w2(0.08), bal.position.y + w2(0.08), bal.position.z + w2(0.08), w2(0.6), 0.4, w2(0.6), 0.28, 0.13, sBuf, 0.7, SPUIT);
    }

    // sporen
    if (inRit && !val && zz - spoorZ > 0.42) {
      const i = spoorN = (spoorN + 1) % SPOOR; spoorZ = zz; spoorT[i] = tijd; spoorGrond[i] = !lucht1 && s.h < 0.02 ? 1 : 0;
      for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) { pad.punt(zz + 0.45, s.x + (k ? 0.38 : -0.38) + j * 0.05 - 0.075, 0.012, v1); v1.toArray(spoorPos, (i * 8 + k * 4 + j) * 3); }
      spoorGeo.attributes.position.needsUpdate = true;
    }
    for (let i = 0; i < SPOOR; i++) { const a = spoorGrond[i] && i !== (spoorN + 1) % SPOOR && spoorGrond[(i + 1) % SPOOR] | (i === spoorN) ? klem(1 - (tijd - spoorT[i]) / SPOORTIJD) : 0, u = i === (spoorN + 1) % SPOOR ? 0 : a; for (let j = 0; j < 8; j++) spoorA[i * 8 + j] = u; }
    spoorGeo.attributes.aA.needsUpdate = true;
    if (inRit && !lucht1 && !val && dt > 0 && s.h < 0.02) { if (abs(vx) > 2) spuit(zz, s.x, vx > 0 ? -1 : 1, 7, 2.7, s.v * 0.8); else if (Math.random() < 0.35 && !s.einde) spuit(zz, s.x, 0, 1, 0.8, s.v * 0.5); }

    // elastiek
    koordT += dt; const zicht = s.z < 25; koorden[0].visible = koorden[1].visible = zicht;
    if (zicht) for (let i = 0; i < 2; i++) {
      const k = i ? 1 : -1; pad.punt(0.9, k * 1.95, 1.02, v3); const ax = v3.x, ay = v3.y, az = v3.z;
      if (!inRit) { pad.punt(zz - 0.72, k * 0.36, 0.36, v3); koord(i, ax, ay, az, v3.x, v3.y, v3.z); }
      else { const uit = exp(-koordT * 3.2) * cos(koordT * 26); pad.punt(0.9 - 1.5 * uit, 0, 1 - 0.1 * abs(uit), v3); koord(i, ax, ay, az, v3.x, v3.y, v3.z); }
    }
    oudeX = s.x; oudeH = s.h;
  }
  // Race: de andere spelers op hun eigen plek (uit het netwerk, al vloeiend gemaakt). Eén eenvoudige slee per plek, pas gemaakt als hij nodig is.
  const tegen = [];
  function tekenAnderen(lijst, z0, x0) {
    for (const t of tegen) if (t) t.visible = false;
    for (const a of lijst || []) {
      if (a.z < z0 - 25 || a.z > z0 + 215) continue;
      if (a.z < z0 + 2.5 && abs(a.x - x0) < 1) continue;   // in of vlak achter de eigen slee (spelers botsen niet): anders staat hij tussen de camera en jou in
      if (!tegen[a.plek]) scene.add(tegen[a.plek] = maakTegenstander(KLEUREN[a.plek] || '#ffffff'));
      const t = tegen[a.plek]; t.visible = true;
      w.pad.matrix(a.z, a.x, a.h, m1); m1.decompose(t.position, t.quaternion, t.scale);
      if (a.toestand === 'straf') t.rotateZ(0.55);   // ligt even stil na een botsing
    }
  }
  const LIJN = {};
  const POSE = { hang: 0, hurk: 0, armen: 0, terug: 0, sta: 0, tijd: 0, onrust: 0, kijk: 0, vaart: 0, werp: 0 };
  // Kaart: de camera volgt een route die doorloopt, niet het bos op de middellijn.
  const kaartX = z => { for (const sp of level.splitsingen ?? []) if (z > sp.zA && z < sp.zE) return (sp.dood ? -sp.dood : sp.goud) * w.pad.uitwijk(z); return 0; };
  let tNu = 0, zijX = 0;                // rijtijd en dwarspositie van het beeld (voor de schaduwkaart)
  let camZ = Infinity; const CAMSTAAT = {};   // na een val in een doodlopend eind: verder dan camZ volgt de camera de slee niet

  function teken(state, dt, opt = {}) {
    const modus = opt.modus || 'rit', g = opt.gebied ?? level?.g ?? 0;
    dt = klem(dt || 0, 0, 0.1); tijd += dt;
    if (modus === 'rit' || modus === 'start') { if (state && (state.level !== level || !w)) zetLevel(state.level); }
    else if (!w || (modus === 'kaart' && level.g !== g)) zetLevel(levelVoor(g * 10 + 3));
    if (opt.slee) zetSlee(opt.slee); else if (!slee) zetSlee(SLEEEN[0].id);
    if (!w) return;
    maat(); meet(modus);
    const uTijd = rustig ? 4 : tijd; U.uTijd.value = rustig ? tijd * 0.4 : tijd; lucht.u.uTijd.value = uTijd;
    let z = 0, t = tijd, spel = modus === 'rit' || modus === 'start';
    routeNu = spel ? state.route || 0 : 0; verjaagd = spel ? state.verjaagd || null : null; zijX = 0;
    sokkel.visible = modus === 'winkel'; sporen.visible = spel; figuur.visible = modus !== 'kaart'; rijder.groep.visible = modus !== 'winkel';
    if (spel) {
      z = state.z; t = tNu = state.t;
      if (oudeStatus !== 'start' && state.status === 'start') herstel();
      oudeStatus = state.status;
      tekenSlee(state, dt, klem(opt.trek || 0)); tekenAnderen(opt.anderen, state.z, state.x);
      if (state.z > camZ) { Object.assign(CAMSTAAT, state).z = camZ; stapCamera(cam, CAMSTAAT, dt, { rustig }); } else stapCamera(cam, state, dt, { rustig });
      camera.position.set(cam.positie.x, cam.positie.y, cam.positie.z); v1.set(cam.kijkpunt.x, cam.kijkpunt.y, cam.kijkpunt.z); camera.fov = cam.beeldhoek; zijX = cam.x;
      if (feest) { confT -= dt; if (confT <= 0) { confT = 0.05; for (const k of [-1, 1]) { w.pad.punt(state.z + 9, k * 5, 1.4, v2); for (let i = 0; i < 2; i++) deel(v2.x, v2.y, v2.z, -k * (1 + Math.random() * 5), 6 + Math.random() * 5, w2(3), 1.6 + Math.random(), 0.17, FEEST[floor(Math.random() * 6)], 1, SNIPPER, Math.random() * 6); } } }
    } else {
      tekenAnderen();
      schim.visible = modus === 'winkel'; ring.visible = hoop.visible = bal.visible = koorden[0].visible = koorden[1].visible = false; oudeStatus = '';
      if (modus === 'kaart') {
        kaartT += dt * (rustig ? 3 : 6.5); z = 14 + kaartT % max(40, level.lengte - 70);
        zijX = kaartX(z);
        w.pad.punt(z - 9, kaartX(z - 9) + 1.5 * sin(kaartT * 0.03), 6.4, camera.position); w.pad.punt(z + 22, kaartX(z + 22), 1.2, v1); camera.fov = 56;
      } else {                         // winkel: echte slee op een ijssokkel, zelfde licht als op de baan
        const zw = 14; z = zw; w.pad.punt(zw, 0, 0.42, figuur.position); figuur.quaternion.identity(); figuur.rotation.y = tijd * (rustig ? 0.25 : 0.55) + 2.4; kantel.rotation.set(0, 0, 0); kantel.position.set(0, 0, 0); sleeHouder.position.set(0, 0, 0); sleeHouder.rotation.set(0, 0, 0); slee.userData.chassis.position.y = 0;
        sokkel.position.copy(figuur.position); schim.position.copy(figuur.position); schim.position.y += 0.015; schim.quaternion.copy(figuur.quaternion); schim.scale.set(1.3, 1, 2.5); schim.material.uniforms.uS.value = 0.45; schim.material.uniforms.uZ.value = 0.2;
        w.pad.punt(zw - 3.9, 0, 1.85, camera.position); v1.copy(figuur.position); v1.y += 0.42; camera.fov = 46;
      }
    }
    camera.aspect = breed / hoog; camera.updateProjectionMatrix(); camera.lookAt(v1); camera.updateMatrixWorld();
    uSchaal.value = hoog * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * PI / 360));
    // rook van de ijswagens, nooit aan de kant van de veilige lijn
    rookT -= dt; if (rookT <= 0 && dt > 0) { rookT = 0.11; for (const o of w.wagens) if (o.z > z - 4 && o.z < z + 85) { w.pad.punt(o.z, w.mid(o) + wagenX(o, t) - 0.6, 3.15, v2); deel(v2.x, v2.y, v2.z, -o.s * 0.5 + w2(0.15), 0.9, w2(0.2), 1.3, 0.22, GRIJS, 0.42, ROOK); } }
    werkDeeltjes(dt);
    schudHindernissen(t, dt || 1e-9);
    if (feest && w.poppen) springPoppen();
    tekenWegwijzers(z, spel && state.vast ? state.vast : level.b); toonWijzers();
    for (const s of w.strooi) s.werk(z);
    if (w.beweeg) w.beweeg(tijd);
    for (const c of w.terrein.children) if (c.userData.z) c.visible = c.userData.z[0] < z + 215 && c.userData.z[1] > z - 14;
    if (w.delen) for (const c of w.delen) c.visible = c.userData.z[0] < z + 205 && c.userData.z[1] > z - 14;
    if (w.blokken80) for (const c of w.blokken80) c.visible = camera.position.distanceTo(c.userData.bol.center) < 230 + c.userData.bol.radius;
    achter.position.copy(camera.position);
    bakens[landVan(level.g)].position.set(0, 4 - 6 * klem(z / level.lengte), -mix(265, 190, klem(z / level.lengte)));
    // schaduwkaart volgt in hele texels, zodat schaduwranden niet trillen
    if (zon.castShadow) {
      w.pad.punt(modus === 'winkel' ? z : z + 11, zijX, 0, v2); const px = 34 / 1024, a = v2.dot(zonX), b = v2.dot(zonY); v2.addScaledVector(zonX, Math.round(a / px) * px - a).addScaledVector(zonY, Math.round(b / px) * px - b);
      zon.target.position.copy(v2); zon.position.copy(v2).addScaledVector(zonR, 55);
    } else { zon.target.position.set(0, 0, 0); zon.position.copy(zonR); }
    vlokken.material.uniforms.uT.value = tijd; vlokken.material.uniforms.uCam.value.copy(camera.position);
    const snel = spel && !rustig && state.status === 'rijdt' ? klem((state.v - 14) / 16) + (state.lucht?.soort === 'schans' ? 0.35 : 0) + (state.turbo ? 0.3 : 0) : 0; strepen.visible = snel > 0.02; strepen.material.uniforms.uT.value = tijd; strepen.material.uniforms.uS.value = snel;
    renderer.render(scene, camera);
  }
  const popM = new THREE.Matrix4(), popBron = new THREE.Matrix4();
  function springPoppen() {            // publiek springt bij de finish
    const s = w.poppen; if (!s.rust) s.rust = s.bron.slice();
    for (let i = s.i0; i < s.i1; i++) { popBron.fromArray(s.rust, i * 16); popM.makeTranslation(0, rustig ? 0 : 0.45 * abs(sin(tijd * 6 + i * 1.7)), 0).multiply(popBron); s.zet(i, popM); }
  }

  // --- zelfregeling: gemiddeld > 19 ms over 1 s kost scherpte, pas daarna (volgende rit) de schaduwkaart
  function meet(modus) {
    const nu = performance.now(), d = nu - vorigeKlok; vorigeKlok = nu;
    if (d > 250 || d <= 0) return;
    if (wachtMeet > 0) { wachtMeet -= d / 1000; return; }
    if (modus !== 'rit') { beeldtijd = beeldtijd ? mix(beeldtijd, d, 0.05) : d; return; }
    somT += d; somN++;
    if (somT < 1000) return;
    beeldtijd = somT / somN; somT = somN = 0;
    if (beeldtijd > 19 && kwal < ZONDER_SCHADUW) { kwal++; vuil = true; wachtMeet = 0.5; try { localStorage.setItem(BEWAAR, kwal); } catch { /* alleen deze keer */ } }
  }
  function maat() {
    if (!vuil) return;                 // clientWidth lezen dwingt anders elk beeld een nieuwe opmaak af
    vuil = false;
    const b = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight, r = min(window.devicePixelRatio || 1, RATIO[min(kwal, 3)]);
    if (b === breed && h === hoog && r === renderer.getPixelRatio()) return;
    breed = b; hoog = h; renderer.setPixelRatio(r); renderer.setSize(b, h, false);
  }
  maat();
  return {
    zetLevel, zetSlee, teken, event, maat, scene, geheugen: () => renderer.info.memory.geometries + '/' + renderer.info.memory.textures + '/' + renderer.info.programs.length,
    zetRustig(b) { rustig = !!b; },
    info: () => ({ tekenopdrachten: renderer.info.render.calls, driehoeken: renderer.info.render.triangles, beeldtijd, kwaliteit: kwal }),
  };
}
