// Samen racen (2.1), netwerkdeel: PeerJS (van cdnjs, pas geladen als iemand samen wil racen) en de wifi-ruimte.
// Elk toestel rekent zijn eigen slee; de gastheer stuurt alleen de standen van iedereen door (zie samen.js).
//
// Wifi-ruimte: een browser kan het wifi niet afzoeken. Toestellen achter hetzelfde wifi delen wel één internetadres,
// dus de ruimte-id is een hash van dat adres (opgevraagd bij ipify; het adres zelf gaat niet naar de PeerJS-server).
// De eerste die de ruimte claimt is gastheer, de rest vindt hem daar. Op school of een mobiele hotspot kan een vreemde
// hetzelfde adres hebben: daarom bevestigt de gast eerst ('Race gevonden, meedoen?').
import { maakKamer } from './samen.js';

const PREFIX = 'ijsvonk-w1-';
const PEERJS = 'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.2/peerjs.min.js';
const PEERJS_SHA = 'sha512-o/HHmG8jeysxAxgj7HH5ZZnXOwWYS7D9oGVJH+TdRIpEYj01/m9Dm26vmcOtfhou2QbzPXFdnewbEp6v9I0U0g==';
const IP_URL ='https://api.ipify.org?format=json'; // alleen IPv4: IPv6-adressen verschillen per toestel

// FNV-1a: korte, vaste ruimte-id uit het internetadres.
export function ruimteVan(ip) {
  let h = 0x811c9dc5;
  for (const ch of `ijsvonk|${ip}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

let peerjs = null;
function laadPeer() {
  peerjs ??= new Promise((ok, mis) => {
    const s = document.createElement('script');
    s.src = PEERJS; s.crossOrigin = 'anonymous'; s.integrity = PEERJS_SHA; // een ander bestand weigert de browser
    s.onload = ok; s.onerror = () => { peerjs = null; s.remove(); mis(new Error('laden mislukt')); };
    document.head.append(s);
  });
  return peerjs;
}

async function haalRuimte() {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(IP_URL, { cache: 'no-store', signal: ctl.signal });
    const { ip } = await r.json();
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? ruimteVan(ip) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

// cb: lobby(info, toon) · start(msg) · pakket(msg) · bericht(plek, msg) · weg(plek) · kwijt() · bezet() · fout(tekst)
// ruimte (alleen ?dev): vaste ruimte-id, dan wordt het internetadres niet opgevraagd.
export function maakNet(cb, ruimteVast = '') {
  let sessie = 0;                 // elke stop() maakt oude callbacks onschadelijk
  let peers = [], gastheer = false, hc = null, ik = 0, lobbySpelers = [], gebied = 0, timer = 0, gezien = false, gemeld = false, zoeker = null;
  const kamer = maakKamer(), gasten = new Map(); // peer-id -> verbinding

  const info = () => ({ gastheer, ik, spelers: gastheer ? kamer.spelers() : lobbySpelers, gebied });
  const veilig = (c, msg) => { if (c && c.open) { try { c.send(msg); } catch { /* verbinding weg */ } } };

  function stop() {
    sessie += 1; clearTimeout(timer);
    for (const p of peers) { try { p.destroy(); } catch { /* al weg */ } }
    peers = []; gasten.clear(); kamer.leeg(); hc = null; gastheer = false; ik = 0; lobbySpelers = []; gezien = gemeld = false; zoeker = null;
  }

  // ---- gastheer ----
  function lobbyNaarAllen(toon = false) {
    for (const [p, c] of gasten) veilig(c, { t: 'lobby', jij: kamer.plekVan(p), spelers: kamer.spelers(), gebied, toon });
  }
  function vanGast(c, d) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hallo') {
      if (gasten.has(c.peer)) return;
      if (!kamer.erbij(c.peer)) { veilig(c, { t: 'vol' }); return; }
      gasten.set(c.peer, c);
      lobbyNaarAllen(); cb.lobby(info(), false);
    } else if (gasten.has(c.peer)) cb.bericht(kamer.plekVan(c.peer), d);
  }
  function gastWeg(c) {
    if (!gasten.has(c.peer)) return;
    gasten.delete(c.peer);
    cb.weg(kamer.weg(c.peer));
    lobbyNaarAllen(); cb.lobby(info(), false);
  }
  // Word gastheer van deze wifi-ruimte.
  async function maak(ruimte) {
    stop();
    const s = sessie;
    try { await laadPeer(); } catch { cb.fout('Samen racen lukt nu niet. Is er internet?'); return; }
    if (s !== sessie) return;
    gastheer = true;
    const p = new window.Peer(PREFIX + ruimte); peers.push(p);
    // De makelaar is alleen nodig om gevonden te worden. Valt hij na de eerste keer weg of komt hij terug ('open' komt dan
    // opnieuw), dan loopt de race door: de verbindingen met de gasten gaan rechtstreeks.
    let geopend = false;
    p.on('open', () => { if (sessie === s && !geopend) { geopend = true; cb.lobby(info(), true); } });
    p.on('connection', (c) => {
      c.on('data', (d) => { if (sessie === s) vanGast(c, d); });
      c.on('close', () => { if (sessie === s) gastWeg(c); });
      c.on('error', () => { if (sessie === s) gastWeg(c); });
    });
    p.on('disconnected', () => { setTimeout(() => { if (sessie === s) { try { p.reconnect(); } catch { /* later opnieuw */ } } }, 3000); });
    p.on('error', (e) => {
      if (sessie !== s || geopend || e.type === 'peer-unavailable') return;
      if (e.type === 'unavailable-id') { stop(); cb.bezet(); return; } // iemand anders was net eerder: opnieuw zoeken
      if (!p.open) { stop(); cb.fout('Race maken mislukt. Is er internet?'); }
    });
  }

  // ---- gast ----
  // Verbinding weg of niet gelukt. Zonder herverbinden: een race duurt twee minuten.
  function kwijt() {
    if (zoeker) { const z = zoeker; stop(); z('leeg'); return; }
    const was = gezien; stop();
    if (was) cb.kwijt(); else cb.fout('Geen race gevonden.');
  }
  // Wie de ruimte claimde kan een vreemde zijn: niets aannemen vóór 'Ja, meedoen', alleen plek 0..3, en de eigen plek
  // moet in de lijst staan (anders loopt het beeld vast).
  function vanGastheer(d) {
    if (!gemeld || !d || typeof d !== 'object') return;
    if (d.t === 'lobby' || d.t === 'start') {
      const spelers = Array.isArray(d.spelers) ? [0, 1, 2, 3].filter((i) => d.spelers.includes(i)) : [];
      if (!spelers.includes(d.jij) || (d.t === 'start' && !gezien)) return;
      clearTimeout(timer); gezien = true;
      ik = d.jij; lobbySpelers = spelers; gebied = Math.max(0, Math.min(3, d.gebied | 0));
      if (d.t === 'lobby') cb.lobby(info(), !!d.toon); else cb.start({ gebied, spelers, jij: ik });
    } else if (d.t === 'S') cb.pakket(d);
    else if (d.t === 'vol') { stop(); cb.fout('Deze race zit al vol (4 spelers).'); }
  }
  // Zoek een race op dit wifi. Uitkomst: { soort: 'gevonden' | 'leeg' | 'geen-wifi', ruimte }.
  // Bij 'gevonden' staat de verbinding al open; meld() doet dan echt mee.
  async function zoek() {
    stop();
    const s = sessie, ruimte = ruimteVast || await haalRuimte();
    if (s !== sessie) return { soort: 'gestopt', ruimte: '' };
    if (!ruimte) return { soort: 'geen-wifi', ruimte: '' };
    try { await laadPeer(); } catch { return { soort: 'geen-wifi', ruimte }; }
    if (s !== sessie) return { soort: 'gestopt', ruimte: '' };
    return new Promise((klaar) => {
      zoeker = (soort) => klaar({ soort, ruimte });
      timer = setTimeout(kwijt, 8000); // niemand op deze ruimte (of hij reageert niet)
      const p = new window.Peer(); peers.push(p);
      p.on('open', () => {
        if (sessie !== s) return;
        const v = hc = p.connect(PREFIX + ruimte, { serialization: 'json', reliable: true });
        v.on('open', () => { if (sessie === s && zoeker) { clearTimeout(timer); const z = zoeker; zoeker = null; z('gevonden'); } });
        v.on('data', (d) => { if (sessie === s) vanGastheer(d); });
        v.on('close', () => { if (sessie === s) kwijt(); });
      });
      // Alleen fouten die de verbinding raken; een haperende seinserver terwijl de verbinding openstaat negeren we.
      p.on('error', (e) => { if (sessie === s && !(hc && hc.open && e.type !== 'peer-unavailable')) kwijt(); });
    });
  }
  function meld() {
    const s = sessie;
    gemeld = true;
    veilig(hc, { t: 'hallo' });
    clearTimeout(timer); timer = setTimeout(() => { if (sessie === s && !gezien) kwijt(); }, 8000);
  }

  return {
    zoek, maak, meld, stop, info,
    get actief() { return peers.length > 0; },
    get gastheer() { return gastheer; },
    zetGebied(g) { if (!gastheer) return; gebied = Math.max(0, Math.min(3, g | 0)); lobbyNaarAllen(); cb.lobby(info(), false); },
    naarLobby() { if (!gastheer) return; lobbyNaarAllen(true); cb.lobby(info(), true); },
    // Gastheer: de gast op deze plek laat niets meer horen (tabblad dicht, toestel in slaap): uit de race en de wachtkamer.
    weg(plek) { for (const [p, c] of [...gasten]) if (kamer.plekVan(p) === plek) { gastWeg(c); try { c.close(); } catch { /* al weg */ } } },
    // Gastheer: start iedereen die nu in de wachtkamer zit. Geeft { gebied, spelers, jij } voor de gastheer zelf.
    start() {
      const spelers = kamer.spelers();
      for (const [p, c] of gasten) veilig(c, { t: 'start', jij: kamer.plekVan(p), spelers, gebied });
      return { gebied, spelers, jij: 0 };
    },
    // Gastheer: naar alle gasten. Gast: naar de gastheer.
    zend(msg) { if (gastheer) for (const c of gasten.values()) veilig(c, msg); else veilig(hc, msg); },
  };
}
