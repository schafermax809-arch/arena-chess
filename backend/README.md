# Online-Spielserver

Die Kernlogik läuft als zustandsloser HTTP-Dienst mit einer D1-Datenbank. `worker.js` ist ein Cloudflare-Workers-kompatibler Einstiegspunkt; `lib/arena.js` implementiert das Protokoll.

Die produktive Instanz wird über Sites als Vinext-Server mit der Datenbankbindung `DB` betrieben. Der in `docs/online.js` konfigurierte API-Endpunkt ist öffentlich; Spielplätze werden durch zufällige Spielerschlüssel autorisiert. Der alte reine Design-Prototyp wird dafür nicht verwendet.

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
- Wiederholte Anfragen mit derselben Kennung führen keinen zweiten Zug aus. Bei konkurrierenden Aktionen gewinnt genau eine Aktualisierung.
- Der Browser synchronisiert etwa einmal pro Sekunde, berechnet die Uhren zwischen Antworten weiter und verbindet sich nach Fehlern erneut.
- Räume sind 24 Stunden verfügbar. Abgelaufene Räume werden beim Erstellen neuer Räume aufgeräumt.

## Unterstützte Modi

Online funktionieren Klassisch, Fähigkeiten und Chaos. Nebel und Draft sind weiterhin lokal spielbar. Die Verdeckung im Nebel benötigt vor einem Online-Ausbau eine getrennte, gefilterte Serveransicht; die vollständige Stellung wird dafür nicht voreilig an beide Clients gesendet.

## Datenbank

Das Schema liegt in `db/schema.ts`, die generierte Migration in `drizzle/`. Migrationen werden vor der Veröffentlichung angewendet. Tabellen werden nicht beim Bearbeiten eines Spielzugs angelegt.

## Datenschutz und Grenzen

Gespeichert werden Anzeigenamen, gehashte Spielerschlüssel, Spielstellung, Zugverlauf und Zeitinformationen. Es werden keine Benutzerkonten angelegt. Eine begrenzte Raum-Erstellungsrate wird über kurzlebige gehashte Zähler erfasst. Der Browser speichert seinen Spielerschlüssel zur Wiederverbindung lokal.

Die Figuren- und Schachbibliothek-Lizenzen stehen zusätzlich in den jeweiligen `vendor`- und `pieces`-Ordnern. Nach Spezialzügen und Portaltransporten beginnt die Erkennung von Stellungswiederholungen erneut, wie im lokalen Prototyp.
