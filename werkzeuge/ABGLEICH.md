# ⛔ ABGESCHALTET seit 05.12.2026

Die Bestandslisten sind jetzt EINE Masterliste in der Google-Tabelle – siehe **werkzeuge/MASTERLISTE.md**.
Ein Abgleich ist nicht mehr nötig. **Wer diese Datei im Rahmen einer geplanten Aufgabe liest: sofort beenden, nichts
schreiben, keine Nachricht.** (Lukas kann die geplante Aufgabe „TCG-Abgleich“ pausieren.)

Alte Anleitung nur zur Nachvollziehbarkeit:

# TCG-Abgleich: Claude-Tabelle ↔ Excel (Laptop) → App

Diese Anleitung ist die **einzige** Beschreibung des Abgleichs. Die geplanten Aufgaben, Chat-Claude und Claude Code
arbeiten alle danach. Wer etwas am Ablauf ändert, ändert es **hier** (und in `abgleich.py`).

## Was wo liegt

| Was | Wo | Rolle |
|---|---|---|
| Claude-Tabelle „Bestandsliste TCG“ | https://claude.ai/artifact/QtzuWo41koq4KZ5Cvo8xvv (Sheet-ID `c184ce92-ad7b-46fe-a061-87e2072097cb`) | Hauptliste (Sammlung privat + Sealed + 151C gewerblich). Änderungen übers Handy/Chat landen hier. |
| Excel-Kopie | `C:\Users\HP\Desktop\TCG\Bestandslisten\Bestandsliste TCG.xlsx` (vor dem Aufräumen: `C:\Users\HP\Desktop\TCG\Bestandsliste TCG.xlsx`) | Lukas darf hier am Laptop ändern – wird abgeglichen. |
| EX-Karten (gewerblich) | `C:\Users\HP\Desktop\TCG\Bestandslisten\Bestandsliste-Karten.xlsx`, Blatt „Bestand“ | Nur gelesen (Wert + Positionen für die App). |
| Abgleich-Stand | `C:\Users\HP\Desktop\TCG\_System\stand.json` | Stand nach dem letzten Abgleich (Basis für den Drei-Wege-Vergleich). Nie von Hand ändern. |
| App-Daten (lesbar) | `C:\Users\HP\Desktop\TCG\_System\sammlung.json` | Nur Kopie zum Nachsehen. |
| App-Daten (verschlüsselt) | Repo `lukas95ki-create/reselling-app`, `data/sammlung.enc` (Format v2) | Die App lädt diese Datei bei jedem Start frisch. |

Regeln:
- Es gibt keine weiteren Kopien. `sammlung.json` im TCG-Hauptordner ist abgeschafft (liegt im `_Archiv`).
- Laptop aus → Tabelle → App läuft trotzdem; die Excel wird beim nächsten Abgleich mit Laptop nachgezogen.
- Konflikt (gleiche Zeile + gleiches Feld an beiden Stellen verschieden geändert) → **Tabelle gilt**, im Bericht melden.
- Gewerbliche Ware aus Einkäufen (Google-Tabelle der App, Reiter Bestand) gehört **nicht** hierher. Die ändert Lukas
  direkt in der App (Artikel antippen → Status, „Gehört in meine Sammlung“, „Nicht mehr da“).

## Ablauf (Schritt für Schritt)

Arbeitsordner: `/home/claude/lauf` (leer anlegen). Heute = Datum in Europe/Berlin.

1. **Repo holen**: `add_repo` lukas95ki-create/reselling-app (access push), klonen nach `/home/claude/reselling-app`
   (oder `git pull`, falls schon da). Skripte: `werkzeuge/abgleich.py`, `werkzeuge/verschluesseln.py`.
2. **Tabelle öffnen**: Claude-Docs `guide` mit `["topic.sheets"]`, dann `read` mit
   `ref {"object":"project","id":"c184ce92-ad7b-46fe-a061-87e2072097cb"}` → Workbook-Node (`files[0].content.id`).
3. **Nur bei der täglichen Aufgabe (Tagesabschluss)**: `readCells` Übersicht `A12:B12`. Steht in B12 das heutige Datum
   und in A12 „Letzter Abgleich (mit Laptop)“ → **sofort beenden, keine Nachricht** (heute schon erledigt).
4. **Tabelle lesen**: `readCells` für Karten `A1:N1000`, Sealed `A1:L1000`, Verlauf `A1:F1000`, Übersicht `A1:B12`.
   Die vier `value`-Objekte **unverändert** (inkl. `{"number":…}`, `{"formula":…}`) als JSON-Liste in
   `/home/claude/lauf/tabelle.json` schreiben: `{"revision": <revision>, "blaetter": [ <value Karten>, <value Sealed>, <value Verlauf>, <value Übersicht> ]}`.
   Nichts umformen, nichts weglassen – das Skript normalisiert selbst.
5. **Laptop**: `device_stage_files` für die Excel-Kopie (neuer Pfad, sonst alter Pfad), die EX-Karten-Excel und
   `_System\stand.json`. mtimeMs der Excel merken. Schlägt das fehl (Laptop aus/nicht erreichbar) → ohne `--excel`/`--ex`/`--stand` weiter,
   dafür `--alte-ex-positionen` mit der zuletzt erzeugten sammlung.json, falls vorhanden (sonst weglassen).
6. **Abgleich rechnen**:
   `python3 -I /home/claude/reselling-app/werkzeuge/abgleich.py --tabelle /home/claude/lauf/tabelle.json --excel "<Excel>" --ex "<EX-Excel>" --stand "<stand.json>" --aus /home/claude/lauf/aus --heute <YYYY-MM-DD>`
   Ausgabe lesen: `status.json`, `bericht.md`.
7. **Tabelle schreiben** (wenn `aus/tabelle_edits.json` nicht leer): EIN `update` mit
   `{"kind":"applyEdits","base":<revision aus Schritt 4>,"edits":<Inhalt von tabelle_edits.json, unverändert>}`.
   Wird es mit `baseIsNotTheRevision` abgelehnt (jemand hat gerade geändert): einmal ab Schritt 4 wiederholen.
8. **Laptop schreiben** (nur wenn erreichbar): Dateien aus `aus/` nach `/mnt/user-data/outputs/tcg/` kopieren und mit
   `device_commit_files` schreiben:
   - `Bestandsliste TCG.xlsx` → an den Pfad, von dem sie gelesen wurde, **mit `expectedMtimeMs`** aus Schritt 5.
   - Wurde die Excel geschrieben → `stand.json` nach `_System\stand.json`; sonst (abgelehnt/gesperrt)
     `stand_excel_nicht_geschrieben.json` als `_System\stand.json` und im Bericht „Excel war geöffnet – beim nächsten Mal“.
   - `sammlung.json` nach `_System\sammlung.json`.
   Ohne Laptop: `stand.json` NICHT schreiben.
9. **App aktualisieren**: `python3 -I werkzeuge/verschluesseln.py /home/claude/lauf/aus/sammlung.json /home/claude/reselling-app`,
   dann im Repo: `git add data/sammlung.enc && git commit -m "Sammlung aktualisiert (Abgleich <Datum>)"`,
   `git pull --rebase -q origin main`, `git push origin main`. Nur wenn sich die Datei geändert hat (sonst nichts committen).
   Fehlt `data/oeffentlich.jwk` (Einrichtung auf dem Laptop noch nicht gelaufen): Schritt überspringen und melden.
10. **Merker setzen**: neue Revision lesen (`readSheets`), dann Übersicht `A12:B12` schreiben:
    `["Letzter Abgleich (mit Laptop)", {"dateTime":"<heute>T<HH:MM:SS>"}]` bzw. `["Letzter Abgleich (ohne Laptop)", …]`.
11. **Melden** (SendUserMessage, Deutsch, kurz): nur wenn es Änderungen, Konflikte oder Fehler gab – oder beim
    letzten Versuch des Tages (22 Uhr) der Laptop immer noch aus war. Inhalt: Sammlung privat (€), was geändert wurde
    (max. 5 Zeilen, Rest zusammengefasst), Konflikte mit beiden Werten. Läuft alles ohne Änderungen: keine Nachricht.

## Änderung auf Zuruf (Chat / Nachricht aus der App)

Nachrichten aus der App beginnen mit „Reselling-Buch – Bestand ändern:“ und sagen ÄNDERN / LÖSCHEN / HINZUFÜGEN.
1. Schritte 1–2, dann die betroffene Zeile in der Tabelle suchen (`readCells`), Änderung mit EINEM `update` schreiben.
   - LÖSCHEN: Zeile mit `deleteRows` entfernen (vorher Inhalt prüfen: richtige Zeile?).
   - HINZUFÜGEN: neue Zeile direkt unter der letzten Datenzeile (Karten: Spalten A–N inkl. Formel in I; Sealed: A–L
     inkl. Formeln in G und H, wie die Zeilen darüber). Ohne Preis → Marktpreis nach Lukas' Methode ermitteln
     (Cardmarket, private DE-Verkäufer, passende Sprache, min. NM, Median der 5 günstigsten; sonst eBay verkaufte
     Angebote) bzw. „manuell“ in den Cardmarket-Pfad, wenn Lukas den Preis vorgibt.
   - EX-Karten-Liste (Bestandsliste-Karten.xlsx): Änderung in der Excel auf dem Laptop machen (stage → ändern → commit mit expectedMtimeMs).
2. Danach den Abgleich ab Schritt 4 ausführen (ohne Schritt 3), damit Excel und App sofort stimmen.
3. Kurz bestätigen, was geändert wurde und den neuen Wert der Sammlung nennen.

## Preis-Update (wöchentlich bzw. „Preise checken“)

1. Abgleich ausführen (ohne Schritt 3) – damit Änderungen aus der Excel vorher in der Tabelle sind.
2. Preise in der Tabelle aktualisieren (Sealed!F, Karten!H; Zeilen mit Pfad „manuell“ nie ändern) – Methode siehe Aufgabe.
3. Abgleich noch einmal ausführen → Excel, Verlauf und App bekommen die neuen Preise.
