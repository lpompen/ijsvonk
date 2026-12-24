import { EFFECTEN, renderEffect, SAMPLE_RATE, MAX_STEMMEN, MIX_PIEK } from './synth.js';

let context, master, glijlaag, aan = true, gepauzeerd = false, glijSterkte = 0;
const stemmen = new Set(), buffers = new Map();
// Zelfs vier stemmen op de luidste piek (-12 dBFS) blijven samen onder -1 dBFS.
const LUID = MIX_PIEK / (MAX_STEMMEN * 10 ** (-12 / 20));

function glad(param, waarde, tijd) {           // nooit springen: een sprong hoor je als tik
  const t = context.currentTime;
  param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(waarde, t + tijd);
}
function buffer(naam) {
  if (!buffers.has(naam)) {
    const samples = renderEffect(naam), b = context.createBuffer(1, samples.length, SAMPLE_RATE);
    b.getChannelData(0).set(samples); buffers.set(naam, b);
  }
  return buffers.get(naam);
}
function stop(stem) {
  if (!stemmen.delete(stem)) return;
  glad(stem.gain.gain, 0, 0.02); stem.bron.stop(context.currentTime + 0.03);
}
const zetMaster = () => { if (master) glad(master.gain, aan && !gepauzeerd ? LUID : 0, 0.03); };

export async function ontgrendel() {
  try {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return false;
    if (!context) {
      context = new Audio(); master = context.createGain();
      master.gain.value = aan && !gepauzeerd ? LUID : 0;
      master.connect(context.destination);
      // Eén voor één klaarzetten, zodat een eerste munt de rit niet laat haperen.
      const rij = Object.keys(EFFECTEN), volgende = () => { if (rij.length) { buffer(rij.shift()); setTimeout(volgende, 30); } };
      setTimeout(volgende, 0);
    }
    await context.resume(); return context.state === 'running';
  } catch { return false; }
}
export function speel(naam) {
  if (!aan || gepauzeerd || context?.state !== 'running' || naam === 'glijden' || !Object.hasOwn(EFFECTEN, naam)) return false;
  if (naam === 'finish' || naam === 'verlies') for (const s of [...stemmen]) stop(s);
  if (stemmen.size >= MAX_STEMMEN - 1) stop(stemmen.values().next().value);
  const bron = context.createBufferSource(), gain = context.createGain(), stem = { naam, bron, gain };
  bron.buffer = buffer(naam); bron.connect(gain); gain.connect(master);
  bron.onended = () => { stemmen.delete(stem); bron.disconnect(); gain.disconnect(); };
  stemmen.add(stem); bron.start();
  return true;
}
// De glijlaag start één keer en loopt door; alleen volume en helderheid bewegen mee. In de lucht zakt hij weg.
export function glij(sterkte) {
  const nieuw = Number.isFinite(sterkte) ? Math.max(0, Math.min(1, sterkte)) : 0;
  if (nieuw === glijSterkte && (glijlaag || !nieuw)) return;
  if (!glijlaag) {
    if (context?.state !== 'running') return;
    const bron = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    bron.buffer = buffer('glijden'); bron.loop = true;
    filter.type = 'lowpass'; filter.Q.value = 0.5; filter.frequency.value = 900;
    gain.gain.value = 0;
    bron.connect(filter); filter.connect(gain); gain.connect(master); bron.start();
    glijlaag = { bron, filter, gain };
  }
  glad(glijlaag.gain.gain, nieuw, nieuw ? 0.18 : 0.1);
  if (nieuw) glad(glijlaag.filter.frequency, 700 + 900 * nieuw, 0.18);
  glijSterkte = nieuw;
}
export function pauzeer() { gepauzeerd = true; zetMaster(); for (const s of [...stemmen]) stop(s); }
export function hervat() { gepauzeerd = false; zetMaster(); return context?.state === 'running'; }
export function stopAlles() { for (const s of [...stemmen]) stop(s); glij(0); }
export function zetAan(waarde) { aan = !!waarde; if (!aan) stopAlles(); zetMaster(); }
