# Reselling-Buch – Regeln für Claude (Chat, Claude Code, geplante Aufgaben)

Lukas will nicht mit „zwei verschiedenen Claudes“ reden. Alle arbeiten nach diesem Stand. Wer etwas am Aufbau
ändert, trägt es hier ein (und committet es), bevor er fertig meldet. Antworten an Lukas auf Deutsch, kurz.

**Grundregel:** Eindeutige Anweisungen direkt ausführen. Nur wenn etwas unklar ist, KURZ nachfragen. Antworten kurz halten.

## App
- Statische Web-App (GitHub Pages aus diesem Repo), PC + Handy. Version: `APP_VERSION` in app.js,
  gleichzeitig `CACHE` in sw.js und `?v=` in index.html hochzählen.
- Verkaufsdaten (Einkauf, Bestand gewerblich, Verkäufe, Ausgaben) liegen in Lukas' Google-Tabelle und werden über
  `api()` (Apps-Script-URL + Token aus dem Einrichtungs-Link) gelesen/geschrieben. Das Apps-Script liegt NICHT in diesem Repo.
- Sammlung (privat), Sealed-Langzeitbestand, 151C (gewerblich) und EX-Karten kommen aus `data/sammlung.enc`.

## App für andere Nutzer (seit 06.12.2026)
- Wer die App ohne Zugang öffnet, sieht einen 4-Schritte-Assistenten (`einrichtungZeigen` in app.js):
  1. Vorlage kopieren (`VORLAGE_KOPIE`, leere Tabelle „Reselling-Buch (Vorlage)“ in Lukas' Drive, ID 1xXQMmszXad6VmH3iGHMduZ9vqxHFa9RJ6CZmM5Xknf4),
  2. Apps Script → Neue Bereitstellung (Web-App) + Zugriff erlauben, 3. Menü „Verkäufe → ▶ Ersteinrichtung (neue Nutzer)“
  (`appEinrichtenStart` in Code.gs: legt Blätter/Token/Automatik an, holt Cardmarket-Mails, zeigt + mailt den App-Link), 4. Link öffnen.
- Die Vorlage muss „Jeder mit dem Link: Betrachter“ freigegeben sein (macht Lukas selbst). Keine Daten von Lukas in der Vorlage.
- Mail-Adresse fällt auf die eigene Gmail zurück (`meineMail_()`), App-Adresse auf `APP_STANDARD`.
- Ändert sich das Script, ist die Vorlage veraltet → neue Vorlage nach gleichem Muster bauen und `VORLAGE_KOPIE` anpassen.
- eBay geht bei anderen Nutzern nur mit eigenen eBay-Entwickler-Zugangsdaten; Cardmarket läuft ohne.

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
**eBay-Verkaufspreis (06.12.2026):** nie zum Marktpreis. Marktpreis + 45 %, aufgerundet auf ,99 (z. B. 12,99 → 18,99; 1,50 → 2,99).
Untergrenze: Variantenangebote 0,99 €, Einzelangebote 1,49 €. Koreanische Karten: Versand 0,95 € (Standardbrief).
Koreanische Pokéball-Holos (151): mind. 1,99 €, wertvollere 2,99 € und mehr.
**Immer Gewinn nach Gebühren prüfen** (eBay ca. 11 % vom Gesamtbetrag inkl. Versand + 0,35 € pro Verkauf, echtes Porto, Verpackung ~0,10 €, EK):
bei 0,95 € Versand bleiben vor EK ca. 0,33 € (0,99 €), 0,77 € (1,49 €), 1,22 € (1,99 €), 2,11 € (2,99 €).

## Weitere Werkzeuge von Lukas (nicht vergessen!)
- **Kartenbild-Finder** (Repo `lukas95ki-create/kartenbild-finder`): holt Kartenbilder (Vorder-/Rückseite) von pokezentrum.de
  (mit Erlaubnis). Quelle für Bilder von Einzelkarten-Angeboten.
- **Einzelkarten-Angebotsbilder**: Hintergrund mit offiziellem Set-Logo oben (Logos liefert Lukas), darunter Vorder- und Rückseite.
- **Titelbild-Stil** (Sealed/Bundles): 1600×1600 PNG, dunkler Verlauf, goldener Rahmen, roter Titel, Pillen
  „✓ ORIGINAL POKÉMON KARTEN“ / „✓ SICHERER VERSAND AUS DEUTSCHLAND“, Varianten 1×/3×/5×/10×.
- **eBay-Angebote nur als ENTWURF**: über Lukas' Chrome (Claude in Chrome, er ist eingeloggt). Angebote vorher als Liste
  zeigen, nach seinem „ja“ als Entwurf speichern – nie veröffentlichen, das macht Lukas selbst. Viele → Upload-Datei, auch als Entwürfe. Titel/Beschreibung komplett Deutsch,
  deutsche Kartennamen prüfen, Unsicheres markieren.
  Ist das Bild nicht die echte Karte in der richtigen Sprache (z. B. JP-Bild für koreanische Karte), MUSS in die Beschreibung:
  „Abbildung ist ein Beispielbild – Sie erhalten die koreanische (bzw. jeweilige) Version der Karte.“ Bundles: keine Karte über 0,50 € (Bundle-Check).
