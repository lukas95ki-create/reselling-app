# Umbau: Masterliste in die Google-Tabelle (Stand / Fortschritt)

Von Lukas am 05.12.2026 freigegeben. Wer weitermacht (Chat-Claude, Claude Code, geplante Aufgabe): hier abhaken und committen.

Ziel: EINE Bestandsliste (Masterliste) in Lukas' Google-Tabelle (Apps-Script-Projekt „Verkaufsübersicht“,
Tabelle https://docs.google.com/spreadsheets/d/1KyVQOWu0BCXYFRbLANYOz2Inuw-FLKVzBUUpGycczIQ/edit).
Reiter: Bestand-Übersicht, Gewerblich Karten, Gewerblich Sealed, Privat Karten, Privat Sealed, Bestand-Verlauf.
Die App liest/ändert die Reiter direkt über die bestehende API (Token). Kein Laptop-Abgleich mehr.

Zugang für Claude: nur über Lukas' Chrome (Claude in Chrome). Die Cloud erreicht Google nicht.
Code-Änderungen am Apps Script: im Editor (Monaco-Modelle), speichern, dann Bereitstellung BEARBEITEN → neue Version
(gleiche Web-App-URL behalten!). Backup = Apps-Script-Projektverlauf / alte Bereitstellungsversion.

## Schritte
- [x] 1. Masterliste als xlsx bauen (05.12., Sitzung: /home/claude/master/Masterliste.xlsx; Summen privat 11.278,50 €, gewerblich 1.684,60 €) (Daten: Claude-Tabelle/Excel-Kopie + EX-Karten-Liste), Spalten siehe unten
- [x] 2. (05.12. erledigt: Reiter angelegt, Summen geprüft 12.963,10 / 1.684,60 / 11.278,50) In die Google-Tabelle bringen. Datei → Importieren geht NICHT (Picker-iframe, kein Upload möglich).
        Weg: data/import-einmalig.enc (AES-GCM, Schlüssel nur in der Chat-Sitzung /home/claude/master/schluessel-import.txt)
        im Apps-Script-Editor per JS von raw.githubusercontent.com laden, entschlüsseln, `bestandEinrichten(daten)` ausführen.
        Danach data/import-einmalig.enc aus dem Repo entfernen. Ist der Schlüssel weg: Masterliste neu bauen und neu verschlüsseln.
- [x] 3. Apps Script (Bestand.gs am Ende von Buchhaltung.gs, Fälle in api_): Aktionen `bestandListe` (lesen), `bestandZeile` (ändern/neu/löschen per ID), `bestandMehrere` (viele Zeilen)
- [x] 4. (Version 16, App-Test im Chrome: privat 11.278,50 €, 399/1/50/36 Zeilen) Neue Version bereitstellen (gleiche URL), mit App-Token testen
- [x] 5. App v21: Sammlung/EX aus der API statt data/sammlung.enc; Ändern/Löschen/Hinzufügen direkt speichern (statt Claude-Link)
- [x] 6. Alte Wege abschalten: geplante Aufgabe „TCG-Abgleich“ pausieren, Preis-Update-Aufgabe auf Google-Tabelle umstellen,
        Excel-Listen auf dem Laptop ins _Archiv, Verknüpfung zur Google-Tabelle auf den Desktop, CLAUDE.md/ABGLEICH.md/Skills anpassen
- [x] 7. Gegenprüfen (06.12.): privat Tabelle 4.441,48 + 6.837,02 = 11.278,50 € = App

## Spalten
Karten (alle Karten-Reiter): ID, Karte, Set, Set-Code, Nummer, Sprache, Zustand, Seltenheit, Anzahl, Box, EK/Stk,
Marktpreis/Stk, Marktwert (Formel), Bundle-Check (Formel), eBay-Status, Notiz, Bild (Link), SKU, Erfasst am, Preis-Stand,
Details, Kartencode, Cardmarket-Pfad, Sprach-ID
Sealed: ID, Produkt, Kategorie, Sprache, Anzahl, EK/Stk, Marktpreis/Stk, Marktwert (Formel), EK gesamt (Formel),
eBay-Status, Notiz, Cardmarket-Pfad, Sprach-ID

## Nachtrag 05.12. (21:15)
- [x] Teilmengen rausnehmen (App v22, Script v17: Aktion `artikelTeilen`)
- [x] Preis-Update zweimal pro Woche: Sonntag 19:14 und Donnerstag 0:00 (geplante Aufgaben, laufen über Lukas' Chrome)
- [x] (06.12.: 398 Karten-Zeilen mit Pfad, V1 = Standardversion gewählt; offen: GK-0349 BLK034 nicht gefunden; koreanische Karten haben keinen Cardmarket-Pfad → Preis über eBay verkauft) Cardmarket-Pfade für ALLE Zeilen der Masterliste eintragen (Gewerblich Karten zuerst, dann Privat Karten/Sealed ohne Pfad)
      und für Einkaufs-Artikel (Reiter „Bestand“) Marktwert pflegen. Vorgehen: in Lukas' Chrome Cardmarket-Suche je Karte
      (Set + Nummer + Sprache), Pfad = Teil nach /Products/Singles/ bzw. /Products/, Sprach-ID (1 EN, 3 DE, 6 CN, 7 JP, 10 KR),
      in Blöcken von ~25 Zeilen mit api('bestandMehrere') schreiben ('Cardmarket-Pfad', 'Sprach-ID'). Fortschritt hier notieren.

## Nachtrag 06.12.
- App v24: Bestand oben groß = Marktwert, Einkaufswert als Pille.
- 280 koreanische Karten (ChatGPT-Bestandsaufnahme) als GK-0400 … GK-0569 in „Gewerblich Karten“ (170 Zeilen, gruppiert nach Code+Kategorie).
  Namen über TCGdex (JP-Set, gleiche Nummern) + PokéAPI (DE-Namen). Trainer-/Stadion-Namen englisch mit „DE-Name unsicher“.
  Notiz „Kategorie passt nicht zur Nummer, bitte prüfen“, wo ChatGPT „Full-Art“ bei einer normalen ex-Nummer angab.
  Bilder: wo vorhanden Link aus der Liste (Bunjang/K-TCG Panda), sonst JP-Bild von assets.tcgdex.net als Platzhalter; KR-Bilder fehlen noch.
- Koreanische Karten auf Cardmarket: JP-Produkt mit Sprach-ID 10 (Filter Koreanisch). Monsterball-Holos (Pokéball-Stamp) =
  Set „Pokemon-Card-151-Additionals“, Version V1 (V2 = Meisterball). Alle 170 KR-Zeilen haben Pfad + Preis (06.12., Wert 239,16 €).
  Deutsche Namen der Trainer aus dem Cardmarket-Titel (de). GK-0457 = Zacian-V (S1W 046). GK-0349 Zekrom ex: Lukas sagt 034,
  Cardmarket führt ihn als BLK033 → Pfad Black-Bolt/Zekrom-ex-V1-BLK033.
- Cardmarket drosselt nach ~100 schnellen Abrufen (HTTP 429 + Cloudflare): 2 s Pause pro Abruf, bei 429 30 s warten.

## Bilder ergänzt (06.12., 19:xx)
- 100 Bilder nachgetragen (Gewerblich 71, Privat 29). Quellen: TCGdex (DE-Sets per Abkürzung, z. B. MEG→me01), Kartenbild-Finder
  (sets-data.js), PokeZentrum-Galerien (MEP-Promos, SV11B Black Bolt JP, M6a 30th Celebration JP).
- Bild in anderer Sprache (KR/CN-Karten mit JP-Bild) → Notiz „Bild = Beispielbild …“ → im eBay-Angebot Beispielbild-Hinweis Pflicht.
- CN 30thC = JP-M6a-Nummerierung (Pikachu 017–046/103).
- Offen gewerblich: GK-0021 Pikachu 30thC 037, GK-0414 Zamazenta SV10 107, GK-0457 Zacian-V S1W 046, GK-0458 Schwarzgurt-Training M2a 220.
  Offen privat: 21 Karten (u. a. CP6, SV2a, S12, Classic Collection, CN Gem Packs).
