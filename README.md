# Scheitelpunkt GP

3D-Formel-Rennspiel für den Browser, gebaut für das Handy im Querformat. Eigenständiges Spiel ohne Verbindung zur Formel 1 oder zu realen Teams.

## Spielen

Die Seite im Browser öffnen. Am iPhone in Safari „Teilen“ und „Zum Home-Bildschirm“ wählen, dann startet das Spiel ohne Browserleiste.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | Menü, Anzeigen, Gestaltung |
| `game.js` | Rennablauf, Steuerung, Gegner, Boxenstopp |
| `engine.js` | Strecke, Welt, Autos, Oberflächen |
| `cockpit.js`, `hands.js` | Cockpitansicht und Handschuhe |
| `crew.js` | Boxencrew |
| `sound.js`, `v8klang.js` | Motorklang, Klangdaten des V8 |
| `weather.js` | Wetterverlauf |
| `rennleitung.js` | Flaggen, Safety-Car, VSC, rote Flagge, Strafen |
| `gegner.js` | Verhalten und Strategie der Gegner |
| `qualifying.js` | Qualifying und Startaufstellung |
| `reifen.js` | Reifentemperatur |
| `effekte.js` | Rauch, Staub, Funken, glühende Bremsen |
| `ergebnis.js` | Zieleinlauf, Ergebnis und Rennauswertung |
| `pruefen.html`, `pruefung.js` | Prüfprogramm für Streckendateien |
| `tracks/` | eine Datei je Strecke |

Kein Bauschritt nötig. Lokal testen: `python3 -m http.server` im Ordner starten und `http://localhost:8000` öffnen.

## Neue Strecke

`tracks/spielberg.js` kopieren, Werte ändern und in `index.html` und `pruefen.html` eine weitere `<script>`-Zeile einfügen. Die Felder sind am Dateianfang erklärt. Danach `pruefen.html` öffnen: Die Seite meldet Knicke, Engstellen, Kreuzungen, falsche Boxenmaße und vergleicht Länge und Rundenzeit mit echten Werten.

Fremde Bestandteile stehen in `THIRD_PARTY.md`.
