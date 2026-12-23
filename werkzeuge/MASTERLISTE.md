# Masterliste (seit 05.12.2026) – so arbeiten Claude und die App damit

**Eine Liste:** Lukas' Google-Tabelle „Verkaufsübersicht“
(https://docs.google.com/spreadsheets/d/1KyVQOWu0BCXYFRbLANYOz2Inuw-FLKVzBUUpGycczIQ/edit), Reiter
`Bestand-Übersicht`, `Gewerblich Karten`, `Gewerblich Sealed`, `Privat Karten`, `Privat Sealed`, `Bestand-Verlauf`.
Keine Excel-Kopien, kein Abgleich mehr. (Der frühere Abgleich – ABGLEICH.md – ist abgeschaltet.)

- Gewerblich = alles, was über eBay/Cardmarket verkauft wird (EX-Karten, 151C, neu erfasste Verkaufskarten).
- Privat = Sammlung und Sealed-Langzeitbestand. Lukas sagt bei jeder Runde, was es ist.
- Jede Zeile hat eine feste Artikelnummer (GK-/GS-/PK-/PS-0001 …). Sie wird NIE doppelt vergeben (Zähler im Script,
  auch nach Löschen nicht wiederverwendet). Diese Nummer kommt bei eBay als **SKU** ins Angebot. Formel-Spalten (Marktwert, Bundle-Check, EK gesamt) nie von Hand schreiben.
- Gewerbliche Ware aus Einkäufen mit Rechnung steht weiter im Reiter `Bestand` (Buchhaltung, Artikel-ID A-…) – das ist NICHT die Masterliste.

## Schnittstelle (Apps Script, Datei Buchhaltung.gs, Code-Kopie: werkzeuge/apps-script/Bestand.gs)
- `bestandListe` → `{blaetter:{Name:{spalten,zeilen,bereich,art}}, verlauf, stand}`
- `bestandAendern` → eine Änderung; `bestandMehrere` → `{aenderungen:[…]}`. Eine Änderung ist
  `{blatt, id, felder:{Spalte:Wert}}` | `{blatt, neu:{Spalte:Wert}}` | `{blatt, id, loeschen:true}` | `{blatt, id, verschiebenNach, felder}`.
  Spaltennamen genau wie im Kopf der Reiter. `bestandMehrere` schreibt danach die Tageszeile im Verlauf.
- Änderungen am Script: im Apps-Script-Editor speichern, dann **Bereitstellen → Bereitstellungen verwalten → Bearbeiten →
  Neue Version** (gleiche Web-App-URL!). Formeln im Script mit `;` (deutsches Gebietsschema).

## Wie Claude (Chat) arbeitet – über Lukas' Chrome
Die Cloud erreicht Google nicht. Claude öffnet in Lukas' Chrome die App https://lukas95ki-create.github.io/reselling-app/
(dort ist der App-Zugang eingerichtet) und ruft im Tab per javascript_tool die App-Funktion `api(aktion, daten)` auf:
- lesen: `(await api('bestandListe')).daten`
- schreiben: `await api('bestandMehrere', {aenderungen:[…]})`, danach `SAM.status='leer'; samLaden()`.
Den Token nie auslesen oder ausgeben. Aus javascript_tool nur kurze Zusammenfassungen zurückgeben.

### Karten erfassen (Lukas liest vor)
1. Zuerst sagen, wie verstanden (Bereich, Blatt), auf Okay warten.
2. Pro Karte eine `neu`-Änderung (Karte, Set, Set-Code, Nummer, Sprache, Zustand, Seltenheit, Anzahl, Box, EK/Stk, Erfasst am).
   Gleiche Karte in derselben Box schon da → Anzahl erhöhen statt neue Zeile.
3. Marktpreis nach Lukas' Methode ermitteln (Cardmarket, private DE-Verkäufer, passende Sprache, min. NM, Median der 5 günstigsten;
   sonst eBay verkaufte Angebote), `Marktpreis/Stk` + `Preis-Stand` setzen.
4. Bild im Kartenbild-Finder (Repo kartenbild-finder) suchen; fehlt es, ergänzen; Link in `Bild (Link)`.
5. Am Ende: Anzahl erfasster Karten, neuer Wert gewerblich/privat.

### Preis-Update (wöchentlich / „Preise checken“)
Liste lesen, für jede Zeile mit Cardmarket-Pfad (nicht „manuell“) den Preis holen, alle Änderungen mit EINEM `bestandMehrere`
schreiben (`Marktpreis/Stk`, `Preis-Stand`). Meldung: Wert heute, Veränderung zum letzten Verlauf, 3 größte Bewegungen.

## Verkäufe ↔ Bestand (seit 05.12.2026, Script v18, App v23)
- Bei jedem Lauf (eBay/Cardmarket-Abruf) ordnet `bestandVerkaeufeZuordnen_` neue Verkäufe den gewerblichen Masterlisten-Zeilen zu:
  zuerst über die SKU (= Artikelnummer), sonst über den Namen (Karte + Nummer bzw. Produkt), nur wenn eindeutig.
  Zuordnung landet im Reiter „Zuordnung“ (EK = Anzahl × EK/Stk), Anzahl in der Masterliste sinkt, bei 0 → eBay-Status „verkauft“.
- Einkaufs-Artikel (E-…) ordnet wie bisher `ekAktualisieren_` zu (SKU oder Suchbegriff).
- Nicht zuordenbar → in der App rot „Bitte zuordnen“ mit den 3 wahrscheinlichsten Artikeln als Knöpfe (API `zuordnen` bzw. `bestandZuordnen`).
- Manuelles Entfernen einer Zuordnung bucht die Masterlisten-Anzahl NICHT zurück – dann Anzahl in der App korrigieren.

## Standard-Porto & Mix-Lots (seit 06.12.2026, Script v19)
- Steht in der **Notiz** einer gewerblichen Masterlisten-Zeile `Porto: 1,80`, setzt `portoStandard_()` (Buchhaltung.gs, läuft am Anfang
  von `ekAktualisieren_`) bei allen dieser Zeile zugeordneten Verkäufen ohne Porto diesen Wert.
- **GS-0001** „Pokemon Karten Sammlung 100 Deutsch 5 V EX GX 25 Glitzer Holo“ = eBay-Mix-Lot (75 normal + 25 Holo + 5 EX). EK/Stk 3,875 €
  (75×0,01 + 25×0,025 + 5×0,50), Porto 1,80 €. Name = Anfang des eBay-Titels → Verkäufe werden automatisch zugeordnet,
  solange Anzahl > 0. Neue Lots gepackt → Anzahl in der App erhöhen.
- **GS-0002** „Pokemon Karten Sammlung 100 Deutsch 3 V EX GX 15 Glitzer Holo“ = kleines Mix-Lot (82 normal + 15 Holo + 3 EX),
  EK/Stk 2,695 €, Porto 1,80 €, VK 9,99 €. Produktnamen müssen sich unterscheiden (sonst nicht eindeutig → keine Zuordnung).
- EK-Sätze Lukas: Common 1 ct, Holo 2,5 ct, EX 50 ct pro Karte.

## Porto-Automatik im Einkaufs-Bestand (seit 13.12.2026, Script v20)
- `portoStandard_()` liest jetzt zusätzlich die Spalte „Notiz“ im Reiter `Bestand` (Einkaufsartikel E-…). Steht dort `Porto: x,xx`,
  bekommen alle diesem Artikel zugeordneten Verkäufe ohne Porto diesen Wert (einmal pro Verkauf).
- **E-2026-0002-1** (151C Surprise Slim Booster Box): Notiz `Porto: 7,00 € (pro Sendung, 1–4 Boxen)`. Bleibt im Reiter `Bestand`, NICHT in die Masterliste (sonst doppelt).
- GS-0001/GS-0002 (100er-Lots): Porto jetzt 2,00 €.
- Einzelkarten: keine Porto-Notiz (kommt im Januar 2027).

## Automatische EK-Zuordnung (seit 22.12.2026, Script v21)
- Suchbegriffe werden **Wort für Wort** verglichen (`suchbegriffPasst_`): alle Wörter müssen im Verkaufstitel stehen, Reihenfolge,
  Sonderzeichen und Plural-s egal. Mehrere Suchbegriffe mit `;` trennen. Produktart immer mit angeben („Box“), sonst passen auch einzelne Booster.
- **E-2026-0002-1**: Suchbegriff `151C Surprise Box` (Cardmarket-Titel: „151C: Collect 151 Surprises Booster Box“).
- Unbezahlte Verkäufe werden erst nach Zahlung zugeordnet (vorher kein Abzug vom Bestand); die Mail „Einkaufspreis fehlt“ kommt erst nach der Zuordnung.
- „+“ im Titel = mehrere Artikel → manuell. Ausnahme: „+“ gehört zum Produktnamen (100er-Lots, `istSammelbestellung_`).
- Reicht der Bestand nicht für die ganze Menge → manuell (keine Teilzuordnung).
- Die Vorlage für andere Nutzer enthält diese Änderung noch nicht.

## Sportkarten (seit 23.12.2026, App v28)
- Eigene Kachel „Sportkarten“ im Bestand (gewerblich und privat). Keine neuen Reiter/Spalten: Sportkarten stehen in `Gewerblich Karten`/`Privat Karten`.
  Die App erkennt sie am **Set** (Topps, Match Attax, Panini, Donruss, Upper Deck) oder an Seltenheit „Sportkarte“.
- Serie (Black Edge, Infinity …) in `Seltenheit`, Kartennummer (BE6, 443) in `Nummer`. Varianten (z. B. Glitzerfolie) in `Seltenheit` dazuschreiben, dann eigene Zeile.
- Nicht auf Cardmarket → Preis = Median der letzten verkauften eBay-Angebote dieser Karte (max. 9, ohne Sets), `Cardmarket-Pfad` = `manuell`, Notiz mit Anzahl der Verkäufe.
