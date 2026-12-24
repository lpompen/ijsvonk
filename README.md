# IJsvonk 2.0.0

Een winterrace voor 6+: veertig slingerende skihellingen in vier gebieden, met splitsingen waar je links of rechts moet kiezen, steile en vlakke stukken, overstekende winterdieren, turbostroken, schansen met salto's en zes verschillende sleeën. Geen accounts, reclame of muziek.

Speel liggend. Trek de slee naar achteren en laat los. Stuur met de pijlen en tik op Spring; op de schans maak je daarmee een salto. Met de knop Sneeuwbal jaag je het eerstvolgende dier van de piste; daarna laadt de bal een tijdje op. Bij een splitsing kies je links of rechts: in het midden staat bos. Een doodlopende route verlaat je via de smalle schans. Op het toetsenbord: pijltjes en spatie, pijl-omlaag of B voor de sneeuwbal. Je hebt één leven per baan: na een botsing begint de baan opnieuw. Haal de finish om de volgende baan te openen. Alleen een beter muntrecord levert extra saldo op. Koop en bevestig een slee in de winkel; sleeën veranderen alleen het uiterlijk.

Start lokaal vanuit deze map met `python -m http.server 8812 --bind 127.0.0.1` en open <http://127.0.0.1:8812>. Na een eerste volledige laadbeurt werkt de geïnstalleerde PWA offline. Voortgang en instellingen staan alleen op dit apparaat; wissen van browsergegevens wist ze ook.

Controleer met `node --test tests/*.test.js`, `node tests/bot.js` en `node tests/kind.js`. Voor de PNG-iconen is alleen Node nodig: `node assets/icons/maak_icons.cjs`. Publicatie is een aparte, expliciete actie via `tests/publish_pages.py`; dit script start niet met de tests.

`js/` bevat de spelmodules en de lokale 3D-bibliotheek, `assets/icons/` de eigen iconen, `tests/` de controles. `manifest.webmanifest` en `sw.js` verzorgen installatie en offline opslag. De versiebron is `js/versie.js`: **2.0.0**. De zichtbare versie staat in het spelvenster. Online staat het spel op <https://lpompen.github.io/ijsvonk/>.
