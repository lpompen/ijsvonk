// Schermen boven het canvas (spec 1.0 §9, 2.0 §5). Leest gegevens en geeft tikken door via `acties`; bevat geen spelregels.
import { GEBIEDEN, LEVELS } from './levels.js';
import { hoogsteOpen, saldo } from './opslag.js';
import { VERSIE } from './versie.js';
import { KLEUREN as SPELERKLEUR, naamVan, tijdTekst } from './samen.js';   // KLEUREN hieronder is van het vuurwerk

const el = id => document.getElementById(id);
const pic = naam => `<svg class="pic" aria-hidden="true"><use href="#i-${naam}"/></svg>`;
const munten = n => `${n} ${n === 1 ? 'munt' : 'munten'}`;
const HUD_BIJ = ['start', 'rit', 'uit', 'pauze'];

export function maakUi(acties) {
  const vlak = el('vlak'), schermen = [...document.querySelectorAll('[data-scherm]')];
  const knoppen = { links: el('stuur-links'), rechts: el('stuur-rechts'), spring: el('stuur-spring'), gooi: el('stuur-gooi') };
  let rustig = false, meldTimer = 0, vorige = {};

  for (const knop of document.querySelectorAll('[data-doe]')) knop.addEventListener('click', () => acties[knop.dataset.doe]());
  el('knop-pauze').addEventListener('click', () => acties.pauze());
  el('gebied-terug').addEventListener('click', () => acties.gebied(-1));
  el('gebied-verder').addEventListener('click', () => acties.gebied(1));
  el('slee-terug').addEventListener('click', () => acties.slee(-1));
  el('slee-verder').addEventListener('click', () => acties.slee(1));
  el('slee-knop').addEventListener('click', () => acties.kassa());
  el('inst-geluid').addEventListener('click', () => acties.wissel('geluid'));
  el('inst-rustig').addEventListener('click', () => acties.wissel('rustig'));
  el('versie').textContent = `IJsvonk ${VERSIE}`;
  // Wachtkamer van een race: de gastheer kiest het gebied. Alleen de eerste vier gebieden hebben een racebaan (spec 2.2 §3).
  const gebiedKnoppen = GEBIEDEN.slice(0, 4).map((g, i) => {
    const knop = document.createElement('button');
    knop.type = 'button'; knop.className = 'knop'; knop.textContent = g.naam;
    knop.addEventListener('click', () => acties.raceGebied(i));
    return knop;
  });
  el('samen-gebieden').replaceChildren(...gebiedKnoppen);
  const speler = plek => `<i class="stip" style="background:${SPELERKLEUR[plek]}"></i>${naamVan(plek)}`;

  // Alleen schrijven als er iets verandert: dit loopt in de beeldlus.
  function zet(sleutel, waarde, doe) { if (vorige[sleutel] !== waarde) { vorige[sleutel] = waarde; doe(waarde); } }
  const beweeg = (e, stappen, duur) => e.animate(rustig ? stappen.map(({ transform, ...rest }) => rest) : stappen, { duration: duur, easing: 'ease-out' });

  function toon(naam) {
    vlak.dataset.fase = naam;
    for (const s of schermen) s.hidden = s.dataset.scherm !== naam;
    el('hud').hidden = !HUD_BIJ.includes(naam);
    el('sturing').hidden = naam !== 'rit';
    document.activeElement?.blur();
    if (naam !== 'rit') hint('');
  }
  // knop: de knop die oplicht; meer knoppen met een spatie ertussen ('links rechts').
  function hint(tekst, knop = '') {
    zet('hint', tekst, t => { el('hint').textContent = t; });
    zet('wijs', knop, k => { for (const [n, e] of Object.entries(knoppen)) e.classList.toggle('wijs', k.split(' ').includes(n)); });
  }
  function roep(tekst) {
    el('roep').textContent = tekst;
    beweeg(el('roep'), [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.1)', offset: .2 }, { opacity: 1, transform: 'none', offset: .7 }, { opacity: 0, transform: 'translateY(-3rem)' }], 900);
  }

  // Vuurpijlen op het eindfeest: één klein 2D-doek.
  const doek = el('vuurwerk'), g = doek.getContext('2d'), KLEUREN = ['#ff7a1a', '#ffd23c', '#5cc8ff', '#ffffff', '#57d98a'];
  let vonken = [], wacht = 0;
  function knal() {
    const x = doek.width * ((Math.random() < .5 ? .03 : .8) + .17 * Math.random()), y = doek.height * (.12 + .45 * Math.random()), kleur = KLEUREN[Math.floor(Math.random() * KLEUREN.length)];
    for (let i = 0; i < 46; i++) {
      const hoek = i / 46 * Math.PI * 2, v = doek.height * (i % 2 ? .3 : .19);
      vonken.push({ x, y, vx: Math.cos(hoek) * v, vy: Math.sin(hoek) * v, leven: 1.5, kleur });
    }
  }
  function vuurwerk(dt) {
    if (doek.width !== doek.clientWidth || doek.height !== doek.clientHeight) { doek.width = doek.clientWidth; doek.height = doek.clientHeight; }
    wacht -= dt;
    if (wacht <= 0) { wacht = rustig ? 1.6 : .45; knal(); }
    g.clearRect(0, 0, doek.width, doek.height);
    const rem = Math.exp(-1.8 * dt), dik = doek.height / 160;
    for (const p of vonken) {
      p.leven -= dt; p.vx *= rem; p.vy = p.vy * rem + doek.height * .12 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = Math.max(0, Math.min(1, p.leven)); g.strokeStyle = p.kleur; g.lineWidth = dik; g.lineCap = 'round';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .09, p.y - p.vy * .09); g.stroke();
    }
    g.globalAlpha = 1;
    vonken = vonken.filter(p => p.leven > 0);
  }

  return {
    canvas: el('spel'), knoppen, toon, hint, vuurwerk,
    melding(tekst) {
      clearTimeout(meldTimer);
      el('melding').textContent = tekst;
      meldTimer = setTimeout(() => { el('melding').textContent = ''; }, 3500);
    },
    zetStaand(staand) { el('draai').hidden = !staand; },
    zetRustig(aan) { rustig = aan; document.body.classList.toggle('rustig', aan); },
    zetNieuweVersie() { el('knop-versie').hidden = false; },
    zetUitleg(aan) { el('uitleg').hidden = !aan; },

    trek(k) {
      zet('trek', Math.round(k * 200) / 2, p => {
        el('boog-vul').style.strokeDasharray = `${p} 200`;
        el('boog').classList.toggle('vol', p >= 100);
      });
    },
    // Loopt elk beeld mee met de rit.
    rit(s, saltoKan) {
      zet('baan', s.level.n, n => { el('baan-naam').textContent = s.level.race ? GEBIEDEN[s.level.g].naam : `Baan ${n}`; });
      zet('deel', Math.round(Math.min(1, s.z / s.level.lengte) * 500) / 5, p => {
        el('balk-vul').style.transform = `scaleX(${p / 100})`;
        el('balk').setAttribute('aria-valuenow', Math.round(p));
      });
      zet('munten', s.munten, n => { el('rit-munten-tekst').textContent = n; });
      zet('bal', Math.floor(s.balKlaar * 50) * 2, p => {
        el('bal-ring').style.strokeDasharray = `${p} 100`;
        knoppen.gooi.classList.toggle('laadt', p < 100);
        knoppen.gooi.setAttribute('aria-label', p < 100 ? 'Sneeuwbal laadt op' : 'Sneeuwbal');
      });
      zet('salto', saltoKan, aan => {
        knoppen.spring.classList.toggle('salto', aan);
        knoppen.spring.setAttribute('aria-label', aan ? 'Salto' : 'Springen');
      });
      zet('pic', saltoKan || s.lucht?.soort === 'schans' ? '#i-salto' : '#i-spring', pic => el('spring-pic').setAttribute('href', pic));
    },
    event(e, s) {
      if (e.type === 'munt' || e.type === 'salto' || e.type === 'pluk') beweeg(el('rit-munten'), [{ transform: 'scale(1.35)', background: '#ff7a1a' }, { transform: 'none' }], 350);
      if (e.type === 'salto') roep('Salto!');
      if (e.type === 'vertrek' && s.kracht >= 1) roep('Volle kracht!');
      if (e.type === 'turbo') roep('Turbo!');
      if (e.type === 'wiebel') roep('Net te laat!');
      if (e.type === 'raak') roep('Raak!');
      if (e.type === 'schade') beweeg(el('flits'), [{ opacity: rustig ? .35 : .8 }, { opacity: 0 }], 450);
    },

    // ── Samen racen (2.1) ──
    // soort: 'zoek' (bezig), 'vraag' (race gevonden, meedoen?) of 'fout'.
    samen(soort, tekst) {
      el('samen-tekst').textContent = tekst;
      el('samen-spelers').hidden = el('samen-gebieden').hidden = el('samen-start').hidden = true;
      el('samen-ja').hidden = soort !== 'vraag';
    },
    wachtkamer(info) {
      el('samen-tekst').textContent = !info.gastheer ? 'Wacht tot de gastheer start…' : info.spelers.length > 1 ? 'Kies een gebied en druk op Start' : 'Wacht op spelers op dit wifi… Zie je de ander niet? Zet Privédoorgifte of VPN uit.';
      el('samen-ja').hidden = true; el('samen-start').hidden = !info.gastheer;
      el('samen-spelers').hidden = el('samen-gebieden').hidden = false;
      el('samen-spelers').innerHTML = info.spelers.map(p => `<li>${speler(p)}${p === info.ik ? ' (jij)' : ''}</li>`).join('');
      gebiedKnoppen.forEach((knop, i) => {
        knop.setAttribute('aria-pressed', String(i === info.gebied));
        knop.hidden = !info.gastheer && i !== info.gebied;   // gasten zien alleen het gekozen gebied
      });
    },
    aftel(n) { zet('aftel', n, v => { el('aftel').textContent = v > 0 ? v : ''; }); },
    plaats(tekst) { zet('plaats', tekst, t => { el('plaats').textContent = t; el('plaats').hidden = !t; }); },
    // rijen: uitslag uit samen.js; nog: de gastheer mag "Nog een race" kiezen; alleen: de gastheer is weg.
    podium(rijen, nog, alleen) {
      zet('podium', JSON.stringify([rijen, nog, alleen]), () => {
        el('podium-lijst').innerHTML = rijen.map(r => `<li${r.ik ? ' class="ik"' : ''}><b>${r.plaats}</b><span>${speler(r.plek)}${r.ik ? ' (jij)' : ''}</span><b>${r.stappen === null ? 'rijdt nog' : tijdTekst(r.stappen)}</b></li>`).join('');
        el('podium-tekst').textContent = alleen ? 'De gastheer is weg.' : rijen.some(r => r.stappen === null) ? 'Wacht op de anderen…' : nog ? '' : 'De gastheer kiest of er nog een race komt.';
        el('podium-nog').hidden = !nog;
      });
    },
    // Tijdens een race: geen Opnieuw, en het pauzescherm stopt de race niet.
    zetRace(aan) {
      vlak.dataset.race = aan ? '1' : '0';
      el('pauze-kop').textContent = aan ? 'Stoppen?' : 'Pauze';
      if (!aan) this.plaats('');
    },

    winst(s, verdiend) {
      for (const e of [el('winst-rit'), el('feest-munten')]) e.textContent = `${s.munten} van ${s.level.munten}`;
      for (const e of [el('winst-erbij'), el('feest-erbij')]) e.textContent = verdiend ? `+ ${munten(verdiend)}` : '';
    },
    verlies(s) {
      const deel = Math.min(1, s.z / s.level.lengte) * 100;
      el('verlies-vul').style.width = el('verlies-slee').style.left = `${deel}%`;
      el('verlies-tekst').textContent = `Nog ${Math.max(1, Math.ceil(s.level.lengte - s.z))} meter tot de finish`;
    },

    kaart(data, gebied) {
      const open = hoogsteOpen(data);
      for (const e of document.querySelectorAll('.saldo')) e.textContent = saldo(data);
      el('gebied-naam').textContent = GEBIEDEN[gebied].naam;
      el('stippen').innerHTML = GEBIEDEN.map((_, i) => `<i${i === gebied ? ' class="nu"' : ''}></i>`).join('');
      el('gebied-terug').hidden = gebied === 0;
      el('gebied-verder').hidden = gebied === GEBIEDEN.length - 1;
      el('kaart-speel').lastElementChild.textContent = `Baan ${open}`;
      el('vlaggen').replaceChildren(...LEVELS.slice(gebied * 10, gebied * 10 + 10).map(({ n, munten: max }) => {
        const dicht = n > open, record = data.records[n - 1], knop = document.createElement('button');
        knop.type = 'button';
        knop.className = `baan${dicht ? ' dicht' : ''}${n === open && data.gehaald < n ? ' nu' : ''}${record === max ? ' vol' : ''}`;
        knop.setAttribute('aria-label', dicht ? `Baan ${n}, op slot` : `Baan ${n}, record ${record} van ${max} munten`);
        if (dicht) knop.setAttribute('aria-disabled', 'true');
        knop.innerHTML = `<span class="stok"></span><span class="doek">${dicht ? pic('slot') : n}</span><span class="record">${dicht ? n : `${record}/${max}${pic('munt')}`}</span>`;
        knop.addEventListener('click', () => {
          if (dicht) beweeg(knop, [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.1)', opacity: .6 }, { transform: 'none', opacity: 1 }], 260);
          else acties.kies(n);
        });
        return knop;
      }));
    },

    // akkoord: eerste tik op Koop is gegeven.
    winkel(data, slee, akkoord) {
      const geld = saldo(data), knop = el('slee-knop'), bezit = data.bezit.includes(slee.id), gekozen = data.actief === slee.id, mist = slee.prijs - geld;
      for (const e of document.querySelectorAll('.saldo')) e.textContent = geld;
      el('slee-naam').textContent = slee.naam;
      el('slee-prijs').hidden = bezit;
      el('slee-prijs').innerHTML = `${pic('munt')}<b>${slee.prijs}</b><span class="lees"> munten</span>`;
      knop.textContent = gekozen ? 'Gekozen' : bezit ? 'Kies' : mist > 0 ? `Nog ${munten(mist)}` : akkoord ? 'Akkoord?' : 'Koop';
      knop.setAttribute('aria-disabled', String(gekozen || (!bezit && mist > 0)));
    },
    instellingen(data) {
      for (const naam of ['geluid', 'rustig']) {
        const knop = el(`inst-${naam}`);
        knop.setAttribute('aria-checked', String(data[naam]));
        knop.lastElementChild.textContent = data[naam] ? 'Aan' : 'Uit';
      }
    },
  };
}
