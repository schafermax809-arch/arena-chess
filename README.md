# arena

Eine ruhige Schacharena mit fünf Spielmodi, animierten Zügen, bewegten Portalen und Spezialfähigkeiten. Für zwei Menschen an einem Gerät.

## Lokal starten

Voraussetzung: Node.js. Es müssen keine Pakete installiert werden.

```sh
npm run dev
```

Die Vorschau öffnet sich unter `http://127.0.0.1:4175`.

```sh
npm test
```

## Spielmodi

- **Klassisch:** vertraute Schachregeln, inklusive Rochade und Bauernumwandlung.
- **Fähigkeiten:** drei Energiepunkte für Figurentausch, Teleport und Wiederkehr.
- **Chaos:** zwei Portalpaare transportieren Figuren und wandern alle drei Runden.
- **Draft:** Beide wählen sieben Offiziere mit jeweils 31 Punkten Budget.
- **Nebel:** eingeschränkte Sicht, verdeckter Seitenwechsel und einmalige Aufklärung.

Figuren können angeklickt oder gezogen werden. Der Ton lässt sich oben einschalten. Die Effekte berücksichtigen die Systemeinstellung für reduzierte Bewegung.

## GitHub Pages

Die vollständige Website liegt in `docs/`. In den Repository-Einstellungen unter **Pages** die Veröffentlichung von **main /docs** auswählen. Die Datei `docs/.nojekyll` deaktiviert Jekyll. Alle lokalen Assets verwenden relative Pfade und funktionieren auch unter einem Repository-Unterpfad.

## Projektstruktur

- `docs/app.js`: Oberfläche, Spielzustand und Eingaben.
- `docs/game.js`: Variantenregeln und Hilfsfunktionen.
- `docs/motion.js`: Animationen, Partikel und optionale synthetisierte Klänge.
- `docs/styles.css`, `docs/menu.css`, `docs/effects.css`: Layout und Darstellung.
- `checks.mjs`: Prüfungen der Spielregeln und Varianten.
- `server.mjs`: lokaler statischer Vorschau-Server.

## Grenzen des Prototyps

Online-Partien, Konten und Ranglisten sind nicht verbunden. Ein Neuladen setzt die Partie zurück. Im Menü und in Dialogen pausieren die Uhren. Spezialzüge, Portaltransporte und Zurücknehmen beginnen die Erfassung von Stellungswiederholungen neu.

## Drittanbieter

- **chess.js 1.4.0**, BSD-2-Clause: `docs/vendor/chess-LICENSE.txt`.
- **cburnett-Schachfiguren** von Colin M. L. Burnett, GPL Version 2 oder neuer: unveränderte SVG-Quelldateien, Lizenz und Herkunft liegen in `docs/pieces/`.
- **DM Sans und Manrope** werden über Google Fonts geladen.

Das Projekt enthält keine Hosting-Zugangsdaten oder serverseitigen Geheimnisse.
