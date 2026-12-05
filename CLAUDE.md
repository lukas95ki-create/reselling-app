# Reselling-Buch – Regeln für Claude (Chat, Claude Code, geplante Aufgaben)

Lukas will nicht mit „zwei verschiedenen Claudes“ reden. Alle arbeiten nach diesem Stand. Wer etwas am Aufbau
ändert, trägt es hier ein (und committet es), bevor er fertig meldet. Antworten an Lukas auf Deutsch, kurz.

**Grundregel:** Bevor du eine Anweisung von Lukas ausführst, fasse kurz zusammen, wie du sie verstanden hast, und warte
auf sein Okay. Bei Unsicherheit sowieso nachfragen. (Ausnahme: geplante Aufgaben, die er schon freigegeben hat.)

## App
- Statische Web-App (GitHub Pages aus diesem Repo), PC + Handy. Version: `APP_VERSION` in app.js,
  gleichzeitig `CACHE` in sw.js und `?v=` in index.html hochzählen.
- Verkaufsdaten (Einkauf, Bestand gewerblich, Verkäufe, Ausgaben) liegen in Lukas' Google-Tabelle und werden über
  `api()` (Apps-Script-URL + Token aus dem Einrichtungs-Link) gelesen/geschrieben. Das Apps-Script liegt NICHT in diesem Repo.
- Sammlung (privat), Sealed-Langzeitbestand, 151C (gewerblich) und EX-Karten kommen aus `data/sammlung.enc`.

## Bestand – EINE Masterliste in der Google-Tabelle (seit 05.12.2026)
- Alles Wichtige: **`werkzeuge/MASTERLISTE.md`** (Reiter, IDs, API `bestandListe`/`bestandAendern`/`bestandMehrere`, wie Claude
  über Lukas' Chrome und die App-Funktion `api()` liest/schreibt, Karten erfassen, Preis-Update).
- Die App (ab v21) liest die Masterliste direkt und speichert Ändern/Löschen/Hinzufügen direkt.
- Abgeschaltet/veraltet: werkzeuge/ABGLEICH.md, abgleich.py, verschluesseln.py, sammlung-hochladen.ps1, data/sammlung.enc
  (nur noch Rückfall, falls die API die Aktion nicht kennt), die Claude-Tabelle „Bestandsliste TCG“ und die Excel-Listen
  auf dem Laptop (werden ins _Archiv verschoben).
- Apps Script: Projekt „Verkaufsübersicht“, Bestand-Code am Ende von Buchhaltung.gs (Kopie: werkzeuge/apps-script/Bestand.gs).
  Nach Änderungen: Bereitstellung BEARBEITEN → neue Version (gleiche URL).

## Ordner TCG auf dem Laptop (`C:\Users\HP\Desktop\TCG`)
- `Bestandslisten\` – nur noch Sicherungen; die Liste selbst ist die Google-Tabelle (Verknüpfung im Ordner)
- `Pokemon\`, `Naruto\`, `Yu-Gi-Oh\` – Bilder/Material nach TCG
- `Notizen\` – z. B. Bezugsquellen-Masterliste
- `_System\` – Altdaten des früheren Abgleichs (nicht mehr benutzt)
- `_Archiv\` – Altes, nichts wird gelöscht
- Nie Dateien löschen. Aufräumen = in `_Archiv\` verschieben.

## Preise
Cardmarket: nur private Verkäufer aus Deutschland, passende Sprache, Einzelkarten min. Near Mint,
Marktpreis = Median der 5 günstigsten. Zu wenige DE-Angebote → EU, Notiz „EU-Verkäufer“. Kein 30-Tage-Schnitt/Trend.
Nicht auf Cardmarket → eBay verkaufte Angebote. Cardmarket-Pfad „manuell“ = Preis von Lukas, nie automatisch ändern.

## Weitere Werkzeuge von Lukas (nicht vergessen!)
- **Kartenbild-Finder** (Repo `lukas95ki-create/kartenbild-finder`): holt Kartenbilder (Vorder-/Rückseite) von pokezentrum.de
  (mit Erlaubnis). Quelle für Bilder von Einzelkarten-Angeboten.
- **Einzelkarten-Angebotsbilder**: Hintergrund mit offiziellem Set-Logo oben (Logos liefert Lukas), darunter Vorder- und Rückseite.
- **Titelbild-Stil** (Sealed/Bundles): 1600×1600 PNG, dunkler Verlauf, goldener Rahmen, roter Titel, Pillen
  „✓ ORIGINAL POKÉMON KARTEN“ / „✓ SICHERER VERSAND AUS DEUTSCHLAND“, Varianten 1×/3×/5×/10×.
- **eBay-Angebote nur als ENTWURF**: über Lukas' Chrome (Claude in Chrome, er ist eingeloggt). Angebote vorher als Liste
  zeigen, nach seinem „ja“ als Entwurf speichern – nie veröffentlichen, das macht Lukas selbst. Viele → Upload-Datei, auch als Entwürfe. Titel/Beschreibung komplett Deutsch,
  deutsche Kartennamen prüfen, Unsicheres markieren. Bundles: keine Karte über 0,50 € (Bundle-Check).
