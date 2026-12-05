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

## Sammlung / Bestandslisten – eine Quelle, ein Ablauf
- Hauptliste: Claude-Tabelle „Bestandsliste TCG“ (https://claude.ai/artifact/QtzuWo41koq4KZ5Cvo8xvv).
- Excel-Kopie auf dem Laptop: `C:\Users\HP\Desktop\TCG\Bestandslisten\Bestandsliste TCG.xlsx` – Lukas darf dort ändern.
- EX-Karten (gewerblich): `C:\Users\HP\Desktop\TCG\Bestandslisten\Bestandsliste-Karten.xlsx`, Blatt „Bestand“.
- Abgleich (Drei-Wege, Tabelle gewinnt bei Konflikt): **`werkzeuge/ABGLEICH.md`** + `werkzeuge/abgleich.py`.
  Täglich 12:00 (Wiederholung bis 22 Uhr alle 2 h, falls der Laptop aus war), vor/nach jedem Preis-Update und auf Zuruf.
- `data/sammlung.enc` wird NUR vom Abgleich geschrieben (Format v2: ECDH P-256 + AES-GCM mit `data/oeffentlich.jwk`;
  der private Schlüssel liegt mit dem Token verschlüsselt in `data/schluessel.enc`). Unverschlüsselte Daten nie committen.
- Nicht mehr benutzen: `werkzeuge/sammlung-hochladen.ps1` / `sammlung-auto.ps1` und die Windows-Aufgabe
  „Reselling-Buch Sammlung hochladen“ (deaktiviert). Sie bleiben nur für den Notfall im Repo.
- Änderungen an Sammlungs-Einträgen aus der App gehen als vorausgefüllte Claude-Nachricht
  („Reselling-Buch – Bestand ändern: …“) – Ablauf siehe ABGLEICH.md, Abschnitt „Änderung auf Zuruf“.

## Ordner TCG auf dem Laptop (`C:\Users\HP\Desktop\TCG`)
- `Bestandslisten\` – die beiden Excel-Listen + `Sicherungen\`
- `Pokemon\`, `Naruto\`, `Yu-Gi-Oh\` – Bilder/Material nach TCG
- `Notizen\` – z. B. Bezugsquellen-Masterliste
- `_System\` – stand.json, sammlung.json (nicht von Hand ändern)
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
