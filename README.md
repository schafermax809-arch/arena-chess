# arena

Eine ruhige Schacharena mit 27 Spielmodi, animierten Zügen, bewegten Portalen und Spezialfähigkeiten. Online mit Einladungslink oder zu zweit an einem Gerät.

**[Arena spielen](https://schafermax809-arch.github.io/arena-chess/)**

Team-Pings markieren Angriff, Hilfe oder einen Zugvorschlag per Pfeil. Sie erscheinen acht Sekunden lang nur im eigenen Team, in Bughouse auch auf dem Partnerbrett. Wähle einen Ping über dem Brett oder halte Shift beim Klicken und Ziehen. Pings ändern weder Spielzüge noch Uhren und erscheinen nicht im Replay.

Alle Bretter unterstützen Figurenziehen mit Maus und Touch, eine Zielvorschau sowie die bestehende Auswahl per Klick. Premoves funktionieren auch beim Ziehen. Esc, Rechtsklick oder Loslassen außerhalb eines gültigen Zielfelds brechen die Geste ab. Pfeiltasten bewegen den Feldfokus auch auf gedrehten und dreiseitigen Brettern.

Neue Räume öffnen zuerst eine gemeinsame **Lobby**. Alle können einen Modus und die Bedenkzeit vorschlagen; ein Wechsel braucht die Zustimmung aller anwesenden Personen. Danach starten alle über „Bereit zum Spielen“. Nach einer Partie führt „Modus wechseln“ zurück zur Lobby. Raumcode, Einladungslink und Zugangsschlüssel bleiben erhalten. Modi mit mehr Plätzen warten auf zusätzliche Teilnehmer. Für einen kleineren Modus können Personen den Raum verlassen und später über denselben Link wieder beitreten. Während einer laufenden Partie ist kein Moduswechsel möglich.

Unter **Teams und Plätze** lässt sich vor dem Start ein freier Platz übernehmen oder direkt mit einem Bot tauschen. Ein Menschentausch braucht die Zustimmung der angefragten Person; Anfragen lassen sich ablehnen oder zurückziehen. Team, Farbe und Spellbound-Rolle folgen dem gewählten Platz. Namen, Zugangsschlüssel und Bot-Stufen bleiben beim jeweiligen Teilnehmer, die Team-Draft-Aufstellung bleibt beim Platz. Jeder Wechsel setzt die menschliche Bereitschaft zurück. Raumcode und Wiederbeitritt bleiben erhalten.

Nach Partieende öffnet **Partie nachspielen** eine eigene Wiedergabe mit Einzelschritten, Zeitleiste, direkt auswählbaren Aktionen, Autoplay und drehbarem Brett. Bughouse erlaubt den Wechsel zwischen beiden Brettern; beide Three-Player-Brettformen und alte Hexräume werden dargestellt. Aufgezeichnet werden die tatsächlichen Brettänderungen einschließlich Spezialzügen, Explosionen, Reservefiguren und Variantenfortschritt. Die Aufzeichnung bleibt bis zum Partieende serverseitig verborgen, auch in Fog-Modi. Neue Partien werden vollständig aufgezeichnet; bei bereits laufenden älteren Räumen beginnt die Aufzeichnung ab dem Update. Ein Rematch startet eine neue Aufzeichnung. Lokale Duelle verwenden ihre vorhandene Zuggeschichte einschließlich Zurücknehmen.

Alle 27 Modi haben eine kurze Erklärung mit drei animierten Schritten. Sie erscheint beim ersten Start des jeweiligen Modus, lässt sich überspringen und über **Modus kurz erklärt** erneut öffnen. Die erste Online-Erklärung läuft vor dem Bereitschaftssignal, sodass dafür keine Spielzeit verbraucht wird. Reduzierte Bewegung wird berücksichtigt. `node backend/tests/review.mjs` prüft Platzwechsel, Zustimmung, Wiederbeitritt, private Aufzeichnungen, exakte Wiedergaben und Erklärungsabdeckung.

Die zwölf neuen Varianten sind für vier Personen ausgelegt. **Relay** teilt eine normale Armee zwischen zwei Teammitgliedern mit abwechselnden Zügen und Schachmatt. **Spellbound** trennt Kommandanten und Magier; Schutz, Frost und Portalversetzung werden als eigene Züge gespielt. **Team Draft** bietet sieben wählbare Offiziersplätze je Armee und 62 gemeinsame Budgetpunkte pro Team in der Lobby. **Team Atomic** sprengt auch verbündete Offiziere, während angrenzende Bauern überleben. **Linked Kings** entscheidet mit dem Verlust eines einzigen Teamkönigs.

**Heist** hat tragbare Relikte, fallengelassene Beute und Rückeroberung. **Dominion** vergibt Gebietspunkte für vier über eine Gegnerrotation gehaltene Mittelfelder. **Bounty** hat wechselnde Kopfgeldfiguren. Beide Punktemodi enden bei zwölf Punkten. **Infection** gibt geschlagene Figuren als einsetzbare Reserve zurück; **Black Market** erlaubt Verstärkung durch verdiente Münzen. **Shapeshift** gibt jeder Armee einen markierten Springer, der beim Schlagen die Form des Opfers annimmt. **Fog Teams** überträgt nur die gemeinsame Teamsicht, verbirgt gegnerisches Material und Zugverläufe und begrenzt auch Bots auf sichtbare Gegner. Die Variantenregeln, Sonderaktionen, Teamergebnisse, Zeitabläufe und Online-Rematches werden durch `node backend/tests/party.mjs` geprüft.

Die Modusnamen sind auf Englisch: Classic, Power Chess, Chaos, Draft, Fog of War, Team Chess, Three Player, Four Player, Juggernaut, Bughouse, Atomic, King of the Hill, Shrinking Arena, Realtime Chess und Secret Missions sowie die zwölf neuen Team- und Mehrspieler-Modi. Die restliche Oberfläche und Regeln bleiben auf Deutsch.

In allen 27 Modi lassen sich freie Lobby-Plätze über **Bot hinzufügen** besetzen. Jeder Bot hat eine eigene Stufe **Einfach**, **Mittel** oder **Schwer**; vor dem Start kann man sie ändern oder den Bot entfernen. Einfach spielt abwechslungsreich und macht mehr Fehler. Mittel bewertet Material, Entwicklung und Figurensicherheit. Schwer berücksichtigt zusätzlich Drohungen, Gabeln und ungedeckte Figuren. Es sind eigene Varianten-Bots ohne Elo-Einstufung. Sie beachten Teamrollen, Portale, Fähigkeiten, Reserven, Missionen und Brettgrenzen. Im Nebel bewerten sie nur ihre sichtbaren Gegnerfiguren und nutzen Aufklärung.

Bots sind automatisch bereit und stimmen Modusvorschlägen sowie Rematches zu. Menschliche Mitspieler müssen weiterhin zustimmen. Bei kleineren Modi werden nur überzählige Bots entfernt; menschliche Plätze bleiben erhalten. Rematches behalten die Schwierigkeitsstufen und wechseln die Rollen. Die stärkere Suche läuft in aktuellen Browsern in einem Web Worker. Der Server vergibt eine an Teilnehmer, Partie und Brettrevision gebundene Berechnung und prüft das Ergebnis über die normalen Zugregeln. Veraltete oder doppelte Ergebnisse spielen keinen zusätzlichen Zug. Fog of War, Fog Teams und Secret Missions werden wegen ihrer privaten Informationen vollständig auf dem Server berechnet. Ältere Browser haben einen einfacheren serverseitigen Fallback. Mindestens ein Teilnehmer muss den Raum geöffnet haben; ohne offene Sitzung werden keine Bot-Züge berechnet. Die Spieluhren laufen wie bisher weiter.

Das Eröffnungsbuch enthält sieben klassische Linien (Italienisch, Damengambit, Caro-Kann, London, Sizilianisch, Französisch und Schottisch) mit 62 exakten Stellungen sowie 365 vorbereitete Varianten-Formationen. Buchzüge müssen legal sein und im Taktikcheck bestehen. Abweichende Stellungen verlassen die Linie. Einfach verwendet kürzere Linien; Mittel und Schwer folgen länger. Die klassische Suche verwendet iterative Vertiefung, Alpha-Beta und Schlagfolgen bis zur Beruhigung der Stellung. Varianten prüfen die Folgen der gemeinsamen Spielregeln und Angriffe aller gegnerischen Armeen, einschließlich Partnerkönigen, Explosionen und verschwindenden Rändern. `node backend/tests/bot-tactics.mjs` prüft konkrete Patzer und die Übereinstimmung der Suchregeln; `node backend/tests/bot-jobs.mjs` prüft Berechnungsaufträge und Privatsphäre. Die Spielstärke ist weiterhin nicht Elo-kalibriert.

`npm run build:openings` erzeugt das vorbereitete Buch neu, `npm run build:bots` bündelt die Browser-Suche mit esbuild 0.28.2. Das fertige Modul liegt als `docs/bot-worker.js` im Repository. Nach Änderungen an Regeln oder Bot-Modulen muss es neu gebaut werden.

Im Aufbau bevorzugen Bots die Entwicklung mehrerer Springer und Läufer. Weitere Bauernvorstöße, frühe Damenausflüge und wiederholte Züge derselben bereits entwickelten Figur werden schwächer bewertet; Rochade erhält in den passenden Modi einen Bonus. Atomic bewertet den tatsächlichen Materialunterschied zwischen der Stellung vor und nach dem Zug. Eine bloß versetzte Figur zählt dadurch nicht als Opfer. Eröffnungspartien in allen 27 Modi und allen drei Stufen werden mit `node backend/tests/bot-opening.mjs` geprüft.

Bei Partieende zeigt jede Arena einen animierten Ergebnisdialog und einen dauerhaften Hinweis über dem Brett: persönlicher Sieg, Niederlage oder Remis. In Team-Modi zählt der Teamsieg auch für bereits ausgeschiedene Partner. Eine ausgeschiedene Armee erhält sofort einen Hinweis, während die übrigen weiterspielen. Die Animationen berücksichtigen reduzierte Bewegung. Rematch und Moduswechsel sind direkt im Ergebnisdialog verfügbar.

Figuren gleiten in allen Arenen zwischen den Feldern. Springer springen mit einem Bogen und weichem Schatten; Schläge blenden die geschlagene Figur aus. Rochaden bewegen König und Turm gleichzeitig, Umwandlungen und Reservefiguren haben eigene Übergänge. Das gilt auch für beide Three-Player-Brettformen und das Partnerbrett in Bughouse. Online werden nur neue Züge animiert; in Fog of War ausschließlich eigene sichtbare Bewegungen. Folgezüge, Premoves, Brettwechsel und reduzierte Bewegung werden berücksichtigt.

Atomic-Schläge haben einen eigenen Effekt: Die angreifende Figur erreicht das Einschlagsfeld, ein Feuerball und zwei Druckwellen breiten sich aus, Funken und unregelmäßige Fragmente der tatsächlich zerstörten Figuren fliegen auseinander. Rauch, Risse und Brandspuren klingen danach aus. Mehr zerstörte Figuren verstärken den Effekt. Überlebende Bauern bleiben sichtbar. Ein kurzer Brettimpuls und ein synthetischer Explosionsklang bei aktiviertem Sound begleiten den Einschlag. Animationen laufen pro neuem Schlag einmal, verändern keine Züge und werden beim Verlassen oder Drehen des Bretts entfernt. Bei reduzierter Bewegung bleibt ein ruhiger Hinweis auf die betroffenen Felder.

Alle 27 Modi funktionieren online. Raum erstellen, Link kopieren und den Freund beitreten lassen. Keine Registrierung. Wiederbeitritt im selben Browser wird unterstützt; Online-Uhren laufen auf dem Server weiter.

Nach Partieende können alle im selben Raum ein **Rematch** anbieten und annehmen. Erst mit der Zustimmung aller startet die neue Partie. Farben und Rollen wechseln, Uhren und Variantenfortschritt werden zurückgesetzt. In Tandem bleiben die Teams zusammen und wechseln Brett und Farbe. Lokal startet ein Rematch direkt mit vertauschten Farben.

Die Spielerzeilen zeigen den **Materialwert**: Bauer 1, Springer und Läufer 3, Turm 5, Dame 9. Ein positives Plus zeigt den Materialvorteil, bei Team-Modi den gemeinsamen Vorteil. Tandem zählt Reservefiguren mit. Im Nebel bleibt der gegnerische Wert verborgen; während des lokalen Seitenwechsels sind beide Werte verdeckt.

Online lässt sich während der gegnerischen Zugzeit ein **Premove** durch Figur und Zielfeld vormerken. Ein weiterer vollständiger Premove ersetzt ihn. Die markierten Felder und die Leiste zeigen den vorgemerkten Zug; Abbrechen, Escape oder Rechtsklick löschen ihn. Beim Zugwechsel wird er erneut auf Gültigkeit geprüft und einmal gesendet. Tandem unterstützt auch Reservezüge. Echtzeit-Schach benötigt keine Premoves, da beide Seiten gleichzeitig ziehen. Das Verlassen der Arena löscht den vorgemerkten Zug.

## Lokal starten

Voraussetzung: Node.js 24. Für die statische Oberfläche und den lokalen Testserver müssen keine Pakete installiert werden.

```sh
npm run dev
```

Die Vorschau öffnet sich unter `http://127.0.0.1:4175`.

Für lokale Online-Räume zusätzlich in einem zweiten Terminal starten:

```sh
npm run dev:api
```

Die lokale Website verwendet dann Port 4176 als API. Die produktive Website verwendet den veröffentlichten Spielserver. Details: [backend/README.md](backend/README.md).

```sh
npm test
```

## Spielmodi

- **Klassisch:** vertraute Schachregeln, inklusive Rochade und Bauernumwandlung.
- **Fähigkeiten:** vier wiederverwendbare Fähigkeiten mit Energieaufladung und Abklingzeiten: Figurentausch, Teleport, Wiederkehr und Bauernvorstoß.
- **Chaos:** zwei Portalpaare transportieren Figuren und wandern alle drei Runden.
- **Draft:** Beide wählen sieben Offiziere mit jeweils 31 Punkten Budget.
- **Nebel:** eingeschränkte Sicht und einmalige Aufklärung. Online werden nur sichtbare Figuren übertragen; lokal gibt es einen verdeckten Seitenwechsel.

In den fünf ursprünglichen Duell-Modi können Figuren angeklickt oder gezogen werden. In den weiteren Arenen werden Figur und Zielfeld angeklickt. Der Ton lässt sich oben einschalten. Die Effekte berücksichtigen die Systemeinstellung für reduzierte Bewegung.

## Neue Varianten

- **Tandem 2v2:** Zwei unabhängige Bretter. Schlagfiguren gehen als einsetzbare Reserve an den Partner. Ein Matt oder Zeitablauf entscheidet den Teamsieg.
- **Explosionsschach:** Jeder Schlag entfernt Angreifer, Opfer und benachbarte Nichtbauern. Der eigene König muss vor Explosionen geschützt bleiben.
- **König des Hügels:** Halte einen König in der Mitte über den nächsten gegnerischen Zug ohne Schach oder gewinne durch Matt.
- **Schrumpfende Arena:** Nach zwölf Einzelzügen verschwindet der nächste äußere Ring. Königsschlag; gleichzeitiger Königsverlust ergibt Remis.
- **Echtzeit-Schach:** Beide ziehen gleichzeitig; die bewegte Figur braucht danach drei Sekunden Pause. Königsschlag, ohne Rochade oder en passant.
- **Geheime Missionen:** Ein privates Figurenziel und zwei geschlagene Figuren ergeben einen zusätzlichen Siegweg. Der Server überträgt den fremden Auftrag erst nach Partieende.

Diese sechs Varianten laufen online. Ihre Regeln werden gemeinsam in `docs/extra-rules.js` validiert. Tandem und Echtzeit prüfen konkurrierende Aktionen auf dem aktuellen Zustand erneut; jede Aktion bleibt durch ihre Kennung idempotent.

## Große Arena

Im Startmenü stehen vier weitere Online-Modi für drei oder vier Personen bereit. Die Dreier-Arena nutzt ein symmetrisches Sechseck mit drei Aufstellungen im 120°-Abstand. Alle anderen Mehrspieler-Modi nutzen ein Kreuzbrett. In beiden Varianten gilt Königsschlag statt Schachmatt. Rot beginnt. Keine Rochade und kein en passant. Bauern werden an der gegenüberliegenden Brettkante automatisch zur Dame. Aufgabe und Zeitablauf eliminieren eine Armee; ausgeschiedene Spieler können zuschauen. Ein Raum startet erst mit allen Mitspielern, ein fünfter Spieler kann nicht beitreten.

- **2v2:** Rot 1 + Rot 2 gegen Blau 1 + Blau 2. Partner sitzen gegenüber und können einander nicht schlagen. Das Team gewinnt nach dem Fall beider gegnerischer Könige.
- **Three Player:** Jeder gegen jeden auf 96 viereckigen Feldern. In der Lobby stehen **Hexagon** und **Compact** zur Wahl; der Vorschlag wird gemeinsam mit dem Modus abgestimmt. Beide Formen haben dieselben Felder, Regeln und drei gleichwertige 16-Figuren-Armeen im 120°-Abstand. Während der Partie kann jeder seine persönliche Brettansicht umschalten, ohne die Stellung zu verändern. Die eigene Armee steht anfangs unten. Türme folgen Feldreihen, Läufer gleichfarbigen Diagonalen; eine Diagonale durch die Mitte hat zwei Fortsetzungen. Legale Ziele werden markiert. Bauern behalten ihre Vorwärtsrichtung über Bereichsgrenzen und werden an einer äußeren Endreihe zur Dame.
- **1v1v1v1:** Jeder gegen jeden auf dem Kreuzbrett. Der letzte König gewinnt.
- **3v1 Juggernaut:** Der Ersteller spielt den Boss mit drei Königstreffern, zwei Damen, die zusätzlich wie Springer ziehen, und dreifacher Bedenkzeit. Nach jedem Herausforderer zieht der Boss. Die ersten beiden Königstreffer verbrauchen den Zug des Angreifers, ohne dessen Figur zu versetzen. Der dritte Treffer besiegt den Boss.

Die gemeinsame Variantenlogik liegt in docs/multiplayer-rules.js und docs/three-rules.js, die Oberfläche in docs/multiplayer.js und docs/three-view.js. docs/hex-rules.js unterstützt bestehende Hexfeld-Partien. Der Server prüft Plätze, Zugehörigkeit, Züge, Treffer und Uhren; private Spielerschlüssel werden nicht an andere Spieler gesendet.

Echte farbige SVG-Figuren zeigen die Teams: Rot/Blau bei 2v2 und Bosskampf, individuelle Spielerfarben in freien Partien. Kleine Nummern unterscheiden verbündete Armeen. Die Quelldateien und Lizenzhinweise liegen unter docs/pieces/teams/. Bereits bestehende Dreier-Partien behalten ihr altes Brett. Neue Clients verwenden die wählbaren Brettformen; Rematches erhalten die gewählte Form.

## GitHub Pages

Die vollständige Website liegt in `docs/`. In den Repository-Einstellungen unter **Pages** die Veröffentlichung von **main /docs** auswählen. Die Datei `docs/.nojekyll` deaktiviert Jekyll. Alle lokalen Assets verwenden relative Pfade und funktionieren auch unter einem Repository-Unterpfad.

## Modus-Thumbnails

Die 27 Modus-Illustrationen liegen unter `docs/thumbnails/`. Sie sind SVGs mit eigenen Kompositionen für Duell, Teleport, Portale, Draft, Nebel, Teams, Sechseck, Viererbrett und Bosskampf. Mit `node scripts/build-thumbnails.mjs` und `node scripts/build-extra-thumbnails.mjs` und `node scripts/build-party-thumbnails.mjs` lassen sie sich ohne zusätzliche Pakete neu erzeugen. Quellen und Lizenzhinweise stehen in `docs/thumbnails/NOTICE.txt`.

## Projektstruktur

- `docs/app.js`: Oberfläche, Spielzustand und Eingaben.
- `docs/game.js`: Variantenregeln und Hilfsfunktionen.
- `docs/motion.js`: Animationen, Partikel und optionale synthetisierte Klänge.
- `docs/online.js`: Raumzugang, Wiederverbindung, Übertragung von Aktionen und Uhrabgleich.
- `backend/`: serverseitige Regeln, Spielplatz-Autorisierung, Datenbankschema und Tests.
- `docs/styles.css`, `docs/menu.css`, `docs/effects.css`: Layout und Darstellung.
- `checks.mjs`: Prüfungen der Spielregeln und Varianten.
- `server.mjs`: lokaler statischer Vorschau-Server.

## Grenzen des Prototyps

Alle 27 Modi sind online spielbar. Im Online-Draft werden die Armeen getrennt gewählt und bleiben bis zum Start geheim. Die Uhren starten erst nach beiden Bestätigungen. Online-Nebel überträgt weder die volle Stellung noch den gegnerischen Zugverlauf. Konten und Ranglisten sind nicht verbunden. Ein Neuladen setzt eine lokale Partie zurück; Online-Räume bleiben 24 Stunden verfügbar und sind im selben Browser wieder erreichbar. Online-Uhren laufen auch im Menü und bei Verbindungsabbrüchen weiter. Lokale Uhren pausieren in Dialogen. Spezialzüge, Portaltransporte und lokales Zurücknehmen beginnen die Erfassung von Stellungswiederholungen neu.

## Drittanbieter

- **chess.js 1.4.0**, BSD-2-Clause: `docs/vendor/chess-LICENSE.txt`.
- **cburnett-Schachfiguren** von Colin M. L. Burnett, GPL Version 2 oder neuer: unveränderte SVG-Quelldateien, Lizenz und Herkunft liegen in `docs/pieces/`.
- **DM Sans und Manrope** werden über Google Fonts geladen.

Das Projekt enthält keine Hosting-Zugangsdaten oder serverseitigen Geheimnisse.
