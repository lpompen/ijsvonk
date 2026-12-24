import { EFFECTEN, parameters, MAX_STEMMEN, MIX_PIEK } from './synth.js';

let context, master, aan = true, gepauzeerd = false, glijSterkte = 0;
const stemmen = new Set();
const ruisBuffers = new Map();
function ruim(stem) {
  if (!stemmen.delete(stem)) return;
  stem.bron.onended = null;
  try { stem.bron.stop(); } catch { /* reeds gestopt */ }
  stem.bron.disconnect(); stem.filter?.disconnect(); stem.gain.disconnect();
}
function volume(waarde, duur = .03) {
  if (!master) return;
  const t = context.currentTime, p = master.gain;
  p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(waarde, t + duur);
}
export async function ontgrendel() {
  try {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return false;
    if (!context) {
      context = new Audio(); master = context.createGain();
      // Vier pieken van -10 dBFS blijven samen onder -1 dBFS.
      master.gain.value = aan && !gepauzeerd ? MIX_PIEK / (MAX_STEMMEN * 10 ** (-10 / 20)) : 0;
      master.connect(context.destination);
    }
    await context.resume(); return context.state === 'running';
  } catch { return false; }
}
const masterVolume = () => aan && !gepauzeerd ? MIX_PIEK / (MAX_STEMMEN * 10 ** (-10 / 20)) : 0;
function begin(naam, sterkte = 1) {
  if (!aan || gepauzeerd || context?.state !== 'running' || !Object.hasOwn(EFFECTEN, naam)) return false;
  if (stemmen.size >= MAX_STEMMEN) {
    if (naam === 'glijden') return false;
    ruim([...stemmen].find(s => s.naam === 'glijden') ?? stemmen.values().next().value);
  }
  const p = parameters(naam), t = context.currentTime, gain = context.createGain();
  let bron;
  if (p.golf === 'sinus') {
    bron = context.createOscillator(); bron.type = 'sine';
    bron.frequency.setValueAtTime(p.frequenties[0], t);
    bron.frequency.linearRampToValueAtTime(p.frequenties[1], t + p.duur);
  } else {
    bron = context.createBufferSource();
    if (!ruisBuffers.has(naam)) {
      const b = context.createBuffer(1, Math.round(p.duur * context.sampleRate), context.sampleRate);
      const samples = b.getChannelData(0); let zaad = 73291;
      for (let i = 0; i < samples.length; i++) {
        zaad = (Math.imul(1664525, zaad) + 1013904223) >>> 0;
        samples[i] = zaad / 2147483648 - 1;
      }
      // Rustige naad van 60 ms in de twee seconden lange glijlaag.
      if (naam === 'glijden') {
        const overlap = Math.round(.06 * context.sampleRate), einde = samples.length - overlap;
        for (let i = 0; i < overlap; i++) {
          const u = i / overlap;
          samples[einde + i] = samples[einde + i] * (1 - u) + samples[i] * u;
        }
      }
      ruisBuffers.set(naam, b);
    }
    bron.buffer = ruisBuffers.get(naam);
    if (naam === 'glijden') { bron.loop = true; bron.loopStart = .06; bron.loopEnd = p.duur; }
  }
  const filter = context.createBiquadFilter(); filter.type = p.golf === 'ruis' ? 'bandpass' : 'highpass';
  filter.Q.value = .0001;
  filter.frequency.setValueAtTime(p.golf === 'ruis' ? p.frequenties[0] : 120, t);
  if (p.golf === 'ruis') filter.frequency.linearRampToValueAtTime(p.frequenties[1], t + p.duur);
  bron.connect(filter); filter.connect(gain); gain.connect(master);
  const piek = 10 ** (p.db / 20) * sterkte;
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(piek, t + .005);
  bron.start();   // vóór stop(), anders gooit de browser InvalidStateError
  const stem = { naam, bron, filter, gain }; stemmen.add(stem);
  bron.onended = () => ruim(stem);
  if (naam !== 'glijden') {
    gain.gain.setValueAtTime(piek, t + p.duur - .03);
    gain.gain.linearRampToValueAtTime(0, t + p.duur); bron.stop(t + p.duur);
  }
  return true;
}
export function speel(naam) {
  if (naam === 'finish' || naam === 'verlies') stopAlles();
  return begin(naam);
}
export function glij(sterkte) {
  glijSterkte = Number.isFinite(sterkte) ? Math.max(0, Math.min(1, sterkte)) : 0;
  const stem = [...stemmen].find(s => s.naam === 'glijden');
  if (!glijSterkte || !aan || gepauzeerd) { if (stem) ruim(stem); return; }
  if (!stem) begin('glijden', glijSterkte);
  else stem.gain.gain.setTargetAtTime(10 ** (parameters('glijden').db / 20) * glijSterkte, context.currentTime, .02);
}
export function pauzeer() {
  gepauzeerd = true; volume(0);
  // Effecten lopen stil uit; hervatten speelt geen oude treffers opnieuw af.
  if (context) for (const s of stemmen) if (s.naam !== 'glijden') {
    try { s.bron.stop(context.currentTime + .03); } catch { /* reeds afgelopen */ }
  }
}
export function hervat() {
  gepauzeerd = false; volume(masterVolume()); glij(glijSterkte);
  return context?.state === 'running';
}
export function stopAlles() { for (const s of [...stemmen]) ruim(s); glijSterkte = 0; }
export function zetAan(waarde) { aan = !!waarde; if (!aan) stopAlles(); volume(masterVolume()); }
