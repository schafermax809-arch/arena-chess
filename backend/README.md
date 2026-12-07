# Online-Spielserver

Die Kernlogik läuft als zustandsloser HTTP-Dienst mit einer D1-Datenbank. `worker.js` ist ein Cloudflare-Workers-kompatibler Einstiegspunkt; `lib/arena.js` implementiert das Protokoll.

Die produktive Instanz läuft direkt im kostenlosen Cloudflare-Workers-Tarif mit einer D1-Datenbank unter der Bindung `DB`. API: `https://arena-online.schafermax809.workers.dev/api`. Die Oberfläche liegt auf GitHub Pages. Der API-Endpunkt ist öffentlich; Spielplätze werden durch zufällige Spielerschlüssel autorisiert.

## Cloudflare veröffentlichen

Die Konfiguration liegt in `wrangler.jsonc`. Worker: `arena-online`, Datenbank: `arena-rooms`. Voraussetzung ist eine Wrangler-Anmeldung mit Zugriff auf das dort eingetragene Cloudflare-Konto. Die Konfiguration enthält keine Zugangsschlüssel. Aus dem Repository-Hauptverzeichnis:

```sh
npx wrangler@4.92.0 login --scopes account:read user:read workers_scripts:write d1:write
npm run migrate:api
npm run deploy:api
```

Migrationen immer vor dem Worker veröffentlichen. Die Datei `worker.js` benötigt weder Vinext noch Sites. Lokal wird weiterhin die unten beschriebene Test-API verwendet.

Workers Free erlaubt derzeit 100.000 Anfragen pro Tag und 10 ms CPU-Zeit pro Anfrage. D1 enthält täglich 5 Millionen gelesene und 100.000 geschriebene Zeilen sowie 5 GB Gesamtspeicher. Bei ausgeschöpften kostenlosen Limits können Partien vorübergehend nicht erreichbar sein; es wurde kein kostenpflichtiger Tarif aktiviert. Die regelmäßigen Statusabfragen beider Spieler zählen mit. Aktuelle Grenzen: [Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/pricing/).

Die frühere Sites-Instanz ist eine getrennte Umgebung. Ihre Räume werden beim Umzug nicht übertragen; für die neue Instanz neue Einladungslinks erstellen.

## Lokal testen

Mit Node.js 24:

```sh
node backend/dev-api.mjs
node server.mjs
```

Die Website unter `http://127.0.0.1:4175` verwendet automatisch die lokale API unter Port 4176. Die lokale API nutzt eine SQLite-Datenbank im Arbeitsspeicher; ein Neustart dieses Testservers löscht seine Testräume. Die produktive D1-Datenbank ist davon getrennt.

```sh
node backend/tests/rooms.mjs
```

## Ablauf

- Ein Raum erhält einen zufälligen Code; der Ersteller spielt Weiß.
- Der Einladungslink enthält nur diesen Code. Der Spielerschlüssel bleibt im Browser und wird als `X-Arena-Token` übertragen.
- Beim Beitritt startet die Partie. Online-Uhren laufen auch bei geschlossenem Dialog, im Menü oder nach einer Trennung weiter.
- Jede Aktion enthält die erwartete Revision und eine eindeutige Kennung. Der Server validiert den Zug und schreibt den neuen Zustand mit einem atomaren Revisionsvergleich.
- Antworten enthalten zusätzlich `round`, Aktionen senden diese Rundennummer mit. Alte Clients ohne Rundennummer bleiben in ihrer ersten Partie kompatibel; ab dem ersten Rematch werden veraltete Aktionen abgelehnt.
- Nach Partieende sammeln `rematch` und `cancel-rematch` die Zustimmung aller ursprünglichen Teilnehmer, auch ausgeschiedener Armeen. Der letzte bestätigte Wunsch erzeugt atomar einen frischen Zustand im selben Raum. Die Zugangsschlüssel bleiben gültig und werden den neuen Farben beziehungsweise Rollen zugeordnet. Wiederholungen werden anhand von Kennung und Spieler-Hash erkannt, auch nach dem Farbwechsel.
- Premoves bleiben im Browser und werden beim eigenen Zug gegen die aktuelle Stellung geprüft. Der Server behandelt sie als normale validierte Aktionen. Auch beendete Partien werden weiter synchronisiert, damit Rematch-Angebote und der Neustart ankommen.
- Wiederholte Anfragen mit derselben Kennung führen keinen zweiten Zug aus. Konkurrierende Schreibvorgänge werden atomar aufgelöst. In Tandem und Echtzeit werden unabhängige, weiterhin gültige Aktionen mit begrenzten Wiederholungen auf den neuesten Zustand angewendet.
- Der Browser synchronisiert etwa einmal pro Sekunde (Echtzeit alle 300 Millisekunden), berechnet die Uhren zwischen Antworten weiter und verbindet sich nach Fehlern erneut.
- Räume sind 24 Stunden verfügbar. Abgelaufene Räume werden beim Erstellen neuer Räume aufgeräumt.

## Unterstützte Modi

Neue Clients erstellen Räume mit `lobby: true`. Ein Beitritt startet dort keine Uhr. `propose-mode` enthält `mode` und `duration`; `vote-mode` enthält die aktuelle `proposalId` und `approve`. Der Vorschlag wird erst nach Zustimmung aller aktuellen Teilnehmer atomar übernommen. Er erzeugt eine frische Lobby-Runde und ordnet die vorhandenen Zugangsschlüssel den Plätzen des neuen Modus zu. `ready` mit `ready: true/false` verwaltet die Bereitschaft; erst mit allen besetzten und bereiten Plätzen startet die Partie beziehungsweise die Draft-Auswahl. Beitritte, Austritte und neue Vorschläge löschen alte Bereitschaften. `leave-room` entfernt den eigenen Platz in der Lobby oder nach Partieende. Ein kleinerer Modus erfordert genügend freie Plätze; kein Teilnehmer wird automatisch entfernt. Konkurrierende Zusagen werden mit begrenzten CAS-Wiederholungen zusammengeführt. Laufende Partien können nicht umkonfiguriert werden. Bestehende Clients ohne Lobby-Flag behalten ihren bisherigen Startablauf.

Alle 15 Modi sind online spielbar. Draft validiert sieben Offiziere und das 31-Punkte-Budget serverseitig, hält die fremde Auswahl geheim und startet die Uhren nach beiden Bestätigungen. Nebel liefert pro Spielplatz nur sichtbare Figuren und eigene legale Züge; vollständige FEN, Zugverlauf und gegnerische Aufklärungsziele werden während der Partie nicht übertragen. Neue Fähigkeiten-Räume verwenden powersVersion: 2 für Energieaufladung, Abklingzeiten und Bauernvorstoß. Bestehende Räume behalten ihre ursprünglichen Regeln.

Mehrspieler-Räume verwenden dasselbe atomare Revisionsprotokoll. Private Sitzplatz-Hashes stehen ausschließlich im gespeicherten Zustand; die öffentliche Antwort enthält nur die freigegebenen Brett- und Spielinformationen. Beitritte wählen einen freien Platz und starten die Partie erst mit allen drei oder vier Personen. Ein gleichzeitiger Beitritt auf denselben Platz gewinnt genau einmal. Die Kreuzbrett-Regeln liegen gemeinsam für Server und Browser in `docs/multiplayer-rules.js`. Das Datenbankschema bestehender Duelle bleibt kompatibel.

Die sechs zusätzlichen Varianten verwenden `docs/extra-rules.js` und eigene Spielplatz-Hashes. Tandem verwaltet zwei getrennte Zugfolgen, vier Uhren, übertragbare Reserven und Rückumwandlung geschlagener Promotionsfiguren. Echtzeit validiert Figurenidentität und drei Sekunden Abklingzeit serverseitig. Missionsziele und Fortschritte werden nur an den zugehörigen Spielplatz ausgegeben; bei Partieende werden beide Ziele veröffentlicht.

## Datenbank

Bot-Plätze werden ausschließlich in einer wartenden Lobby über `add-bot`, `set-bot` und `remove-bot` geändert. Aktionen enthalten `seat` und beim Hinzufügen beziehungsweise Ändern `level` (`easy`, `medium`, `hard`). Die Anfragen benötigen einen menschlichen Spielplatz. Bot-Plätze erhalten keine nutzbaren Zugangsschlüssel. Die öffentliche Antwort enthält `bots` mit den Stufen; interne Zeitpläne und vorberechnete Aktionen bleiben privat. Authentifizierte Raumabfragen berechnen und übernehmen jeweils höchstens eine Bot-Aktion mit CAS-Schutz. Bewertung und Anwendung laufen in getrennten Anfragen; veraltete Echtzeit-Aktionen werden verworfen und neu berechnet. Es gibt keinen zusätzlichen Dienst oder kostenpflichtigen Tarif. `backend/tests/bots.mjs` prüft alle Modi, Stufen, Lobby-Steuerung, Privatsphäre, Sonderregeln und Rematches.

Neue Three-Player-Räume senden `geometry: "three-v1"` und optional `boardLayout: "hexagon"` oder `"compact"`. Vorschläge für diesen Modus enthalten `boardLayout`; alle Teilnehmer stimmen damit auch über die Standardansicht ab. Die beiden Formen teilen dieselbe 96-Felder-Topologie und serverseitige Zugprüfung in `docs/three-rules.js`. Ein persönlicher Ansichtswechsel benötigt keine Serveraktion. Rematches erhalten Geometrie und Raumansicht. Alte Clients ohne diese Felder und bestehende Hexfeld-Partien bleiben kompatibel. `node backend/tests/three-board.mjs` prüft Symmetrie, Bereichsübergänge, Bauern, Premoves, Abstimmungen und Rematches.

Das Schema liegt in `db/schema.ts`, die generierte Migration in `drizzle/`. Migrationen werden vor der Veröffentlichung angewendet. Tabellen werden nicht beim Bearbeiten eines Spielzugs angelegt.

## Datenschutz und Grenzen

Gespeichert werden Anzeigenamen, gehashte Spielerschlüssel, Spielstellung, Zugverlauf und Zeitinformationen. Es werden keine Benutzerkonten angelegt. Eine begrenzte Raum-Erstellungsrate wird über kurzlebige gehashte Zähler erfasst. Der Browser speichert seinen Spielerschlüssel zur Wiederverbindung lokal.

Die Figuren- und Schachbibliothek-Lizenzen stehen zusätzlich in den jeweiligen `vendor`- und `pieces`-Ordnern. Nach Spezialzügen und Portaltransporten beginnt die Erkennung von Stellungswiederholungen erneut, wie im lokalen Prototyp.
