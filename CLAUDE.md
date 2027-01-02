# Reselling-Buch – Regeln für Claude (Chat, Claude Code, geplante Aufgaben)

Lukas will nicht mit „zwei verschiedenen Claudes“ reden. Alle arbeiten nach diesem Stand. Wer etwas am Aufbau
ändert, trägt es hier ein (und committet es), bevor er fertig meldet. Antworten an Lukas auf Deutsch, kurz.

**Grundregel:** Eindeutige Anweisungen direkt ausführen. Nur wenn etwas unklar ist, KURZ nachfragen. Antworten kurz halten.

## App
- Statische Web-App (GitHub Pages aus diesem Repo), PC + Handy. Version: `APP_VERSION` in app.js,
  gleichzeitig `CACHE` in sw.js und `?v=` in index.html hochzählen.
- Verkaufsdaten (Einkauf, Bestand gewerblich, Verkäufe, Ausgaben) liegen in Lukas' Google-Tabelle und werden über
  `api()` (Apps-Script-URL + Token aus dem Einrichtungs-Link) gelesen/geschrieben. Das Apps-Script liegt NICHT in diesem Repo.
- Seite „Verkäufe“ (ab v27): Umschalter Monat/Jahr, Kacheln (Verkäufe, Umsatz, Gewinn, Ø Gewinn, Marge, Gebühren, Porto, offen) mit Vergleich zum Vormonat/Vorjahr; Jahr = Monatstabelle. Rechnet über `vkZahlen()`. Im Tageskopf stehen Umsatz und Gewinn des Tages, Verkäufe ohne EK/Porto als „offen“ (ab v31).
- Sammlung (privat), Sealed-Langzeitbestand, 151C (gewerblich) und EX-Karten kommen aus `data/sammlung.enc`.

## Haupt-App ab v32 (02.01.2027): frühere „Version 2“
- Liegt jetzt im Hauptordner. Alte App: Branch `speicherstand-2027-01-02`. `v2/` leitet nur noch hierher um. Version erhöhen: `APP_VERSION` (app.js), `CACHE` (sw.js), `?v=` (index.html).
- Geplante Aufgaben nutzen im App-Tab `mailUebernehmen`, `S.d`, `ST.d`, `laden`, `api`, `bestandListe`. Diese Namen nicht ändern.
- `einkauf.js`: Einkauf als Dashboard, Startseite mit „Zu erledigen“, Handy-Menü „Mehr“.
- `zahlen.js`: Jede Zahl ist antippbar. `postenDialog(titel, summe, zeilen, kopf)` = Liste in einem Fenster, `kennzahl(was, V, zeitraum)` = Kennzahl einer Verkaufsliste
  (Attribut `data-kz` + `kzVerbinden`), `euerPosten`, `topfPosten`, `einkaufPosten`. Neue Kennzahlen immer so anbinden. Dort auch die Zurück-Taste (`verlaufMerken`, popstate).
- Bestand in Ebenen (`inventar.js`): Kategorie → Gruppen (`INV_GRUPPEN`: Pokémon/Set/Sprache/Art) → Einträge; „Alle Einträge“ bzw. „Alles auf einmal“ zeigt die Liste direkt. `invPokemon(name)` fasst „Mega-Glurak X ex“ und „Glurak VMAX“ zusammen.
- **Wohin ging die Ware?** `W:<Beleg-Nr>` im Steuer-Speicher: b = Bestand, d = direkt an den Kunden (Dropshipping), p = privat. Ohne Eintrag: „Direktversand“ im Namen → d, sonst b.
  d zählt als Ausgabe, aber nicht zum Bestand, und wird einem Verkauf zugeordnet. p zählt weder als Ausgabe noch zum Bestand (Artikel in der Tabelle: Status „Privat“, Notiz „privater Einkauf“).

## Rechnungen (seit v32) – `rechnung.js`
- Lukas will für JEDEN Verkauf eine fortlaufende Rechnung, jederzeit ladbar (PDF gesamt oder ZIP). Nummern `RE-<Jahr>-0001`, automatisch beim Laden der App für Verkäufe ab 01.01.2027 (`rechnungenVergeben`, `cfg:reauto=an`).
  Ältere Verkäufe nur auf Knopfdruck. eBay-Zweitkonto erst, wenn Lukas „gewerblich“ tippt (`RG:<Verkauf-ID>`).
- Speicher (Reiter „Steuer“): `RL:<JJJJ-MM>-<n>` Nummernliste · `R:<Nr>` festgeschriebene Rechnung (ab erstem Laden) · `RB:<Nr>` bezahlt am · `RA:<Verkauf-ID>` Anschrift · `cfg:firma` eigene Angaben.
  Diese Schlüssel NIE von Hand ändern oder löschen. Korrektur nur über Stornorechnung in der App.
- Über 250 € ist die Anschrift des Käufers nötig, bei unklarer Steuerart ist das Laden gesperrt. Eigene Rechnungen (ohne eBay/Cardmarket) zählen ab Bezahlung als Verkauf (`reVerkaeufe`, ID `RE:<Nr>`).
- Das Repo ist öffentlich: Name, Anschrift, Steuernummer von Lukas nur in seiner Tabelle, nie im Code.

## Stornos (seit v33, Wunsch von Lukas 02.01.2027) – `storno.js`
- eBay/Cardmarket-Stornos kommen über den normalen Abruf als Status „Storniert“/„Erstattet“/„Teilerstattet“. Nach jedem Laden räumt `stornoPflegen()` auf:
  Ware zurück in den Bestand (E-… und GK-/GS-), „Verkauft“ → „Auf Lager“, schon festgeschriebene Rechnung → Stornorechnung (bei Teilerstattung danach neue Rechnung).
- Voll erstattet: Lukas entscheidet in der App, ob die Ware zurückkam. `SB:<Verkauf-ID>` = zurueck | weg. Ist der Schlüssel gesetzt, wird nie noch einmal gebucht.
- Zuordnungen stornierter Verkäufe deshalb NICHT zusätzlich von Hand zurückbuchen.

## App für andere Nutzer (seit 06.12.2026)
- Wer die App ohne Zugang öffnet, sieht einen 4-Schritte-Assistenten (`einrichtungZeigen` in app.js):
  1. Vorlage kopieren (`VORLAGE_KOPIE`, leere Tabelle „Reselling-Buch (Vorlage)“ in Lukas' Drive, ID 1xXQMmszXad6VmH3iGHMduZ9vqxHFa9RJ6CZmM5Xknf4),
  2. Apps Script → Neue Bereitstellung (Web-App) + Zugriff erlauben, 3. Menü „Verkäufe → ▶ Ersteinrichtung (neue Nutzer)“
  (`appEinrichtenStart` in Code.gs: legt Blätter/Token/Automatik an, holt Cardmarket-Mails, zeigt + mailt den App-Link), 4. Link öffnen.
- Die Vorlage muss „Jeder mit dem Link: Betrachter“ freigegeben sein (macht Lukas selbst). Keine Daten von Lukas in der Vorlage.
- Mail-Adresse fällt auf die eigene Gmail zurück (`meineMail_()`), App-Adresse auf `APP_STANDARD`.
- Ändert sich das Script, ist die Vorlage veraltet → neue Vorlage nach gleichem Muster bauen und `VORLAGE_KOPIE` anpassen.
- eBay geht bei anderen Nutzern nur mit eigenen eBay-Entwickler-Zugangsdaten; Cardmarket läuft ohne.

## Steuer ab 2027 (seit 28.12.2026, App v29, Script v22) – `steuer.js`
- Lukas liegt 2026 über 25.000 €, ab 01.01.2027 Regelbesteuerung. Kleinunternehmer-Grenze und Monatsbudget sind bei ihm ausgeblendet
  (`regel()`); für andere Nutzer bleiben sie, solange Kleinunternehmer eingestellt ist. 2026 selbst bleibt Kleinunternehmer (EÜR 2026 unverändert).
- Speicher: Reiter „Steuer“ (Schlüssel/Wert) über `api('steuerListe')` / `api('steuerSetzen', {eintraege:{…}})`, Kopie: werkzeuge/apps-script/Steuer.gs.
  `E:<Beleg-Nr>` Herkunft Einkauf: r = Händler-Rechnung 19 % (Vorsteuer), p = privat/Kleinunternehmer/§ 25a-Händler (Differenz), i = Import/keine Rechnung (19 %, keine Vorsteuer)
  · `A:<Artikel-ID>` dasselbe für einen Artikel (E-…-1, GK-, GS-) · `X:<Ausgabe-Nr>` r/n · `V:<Verkauf-ID>` 19/25a von Hand
  · `cfg:modus|turnus|est|karten` · `weg:<Jahr>` schon weggelegt · `P:<Schlüssel>` Einkauf aus Mail.
- Rechnung: normal = Brutto × 19/119; Differenz = max(0, Brutto − EK) × 19/119 je Verkauf. Unklar oder EK fehlt → vorsichtig 19 % und Hinweis.
  Vorsteuer: Einkäufe „r“ und Ausgaben „r“ erst ab Belegdatum 2027, dazu 19/119 der eBay-/Cardmarket-Gebühren.
  `v.gewinn` ist ab 2027 nach Umsatzsteuer, Rohwert der Tabelle in `v.gewinnRoh`.
- Seite „Steuer-Topf“ (`seiteTopf`): weglegen = Umsatzsteuer-Zahllast + Rücklage Einkommensteuer (Standard 25 %, grob).

## Bereich „Steuer“ (seit 01.01.2027, App v30) – `steuerseite.js`
- Eigener Button in der Leiste (`seiteFinanzamt`, Seite `finanzamt`), Tabs Überblick / Absetzen / Aufgaben. Steuer-Topf, Ausgaben und Steuererklärung hängen darunter.
  Lukas will die App als Haupt-App für alles Wichtige: Neues hier einbauen, nicht in extra Dokumente.
- **Jahreswechsel:** Für die Umsatzsteuer zählt der Versandtag. 2026 verkauft, 2027 verschickt → `J:<Verkauf-ID>` = 27 (26 = bis 31.12. abgegeben), zählt als Januar 2027,
  ohne Vorsteuer auf die Gebühren. Offene Pakete ab 10.12.2026 bekommen automatisch 27 (`jwMerken`), Lukas kann es ändern. EÜR-Einnahme bleibt 2026 (Zahlungseingang).
- `T:<Aufgabe>` erledigt am · `H:<Jahr>` Homeoffice-Tage (MM-TT, 6 €/Tag, max. 1.260 €, fließt in die EÜR) · `X:<Ausgabe-Nr>` = a: Ausland ohne USt (§ 13b, 0 €, aber melden).
- Ob Lukas 2026 wirklich über 25.000 € lag, hängt an den noch nicht entschiedenen privaten Verkäufen (Cardmarket, eBay-Zweitkonto). Nie selbst als privat einstufen.

- **Merken (Lukas, 01.01.2027):** Beim geplanten „Dropshipping“ sind das alles Privatleute → Differenzbesteuerung. Einkauf von Privat immer Steuerart `p`, aber nur mit
  Nachweis (Name, Anschrift, Datum, Artikel, Preis). Gewerblicher Verkäufer → Rechnung prüfen (`r`, oder `p` nur bei Kleinunternehmer/§ 25a), Import → `i`.
  Bei Kalkulationen Gewinn immer nach Steuer rechnen.

## Einkäufe aus Mails (geplante Aufgabe, täglich)
- Postfächer (Lukas, 02.01.2027): lukas95.etrade@gmail.com (auch +bestellung), lukas.ebert95@gmail.com und wurpaas@gmail.com. In den letzten beiden eindeutig Privates überspringen.
- Klar geschäftlich → `await mailUebernehmen(p)` im App-Tab. Unklar → `P:<Schlüssel>` = JSON (Aufbau in steuer.js bei `mailEinkaeufe`), Lukas tippt in der App
  „Geschäftlich“ oder „Privat“. `P:… = ja/nein` heißt erledigt, nie noch einmal fragen.
- Porto/Briefmarken/DHL-Marken NICHT als Ausgabe erfassen: Porto steht schon beim Verkauf (sonst doppelt). Unbezahlte Rechnungen erst nach Zahlung.

## Bestand – EINE Masterliste in der Google-Tabelle (seit 05.12.2026)
- Alles Wichtige: **`werkzeuge/MASTERLISTE.md`** (Reiter, IDs, API `bestandListe`/`bestandAendern`/`bestandMehrere`, wie Claude
  über Lukas' Chrome und die App-Funktion `api()` liest/schreibt, Karten erfassen, Preis-Update).
- Die App (ab v21) liest die Masterliste direkt und speichert Ändern/Löschen/Hinzufügen direkt.
- Abgeschaltet/veraltet: werkzeuge/ABGLEICH.md, abgleich.py, verschluesseln.py, sammlung-hochladen.ps1, data/sammlung.enc
  (nur noch Rückfall, falls die API die Aktion nicht kennt), die Claude-Tabelle „Bestandsliste TCG“ und die Excel-Listen
  auf dem Laptop (werden ins _Archiv verschoben).
- Apps Script: Projekt „Verkaufsübersicht“, Bestand-Code am Ende von Buchhaltung.gs (Kopie: werkzeuge/apps-script/Bestand.gs).
  Nach Änderungen: Bereitstellung BEARBEITEN → neue Version (gleiche URL).
- EK-Zuordnung läuft automatisch über SKU/Suchbegriff (seit Script v21 Wort für Wort, Regeln in MASTERLISTE.md).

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
**eBay-Verkaufspreis – feste Regel von Lukas (06.12.2026), Code: `werkzeuge/preisregel.py`:**
- Nie zum Marktpreis verkaufen. Basis = EK, wenn bekannt, sonst Marktpreis.
- Netto = Verkaufspreis + Versand vom Käufer − eBay (ca. 11 % vom Gesamtbetrag + 0,35 €) − echtes Porto − Verpackung (~0,10 €).
- Gewinn (Netto − Basis) muss **mind. 1,00 € und mind. 25 % der Basis** sein, und der Preis mind. Basis + 45 %. Preis auf ,99 aufrunden.
- Beispiele bei 0,95 € Versand: Basis 0,10 € → 1,99 €; Basis 0,50 € → 2,99 €; Basis 12,99 € → 18,99 €.
- **Passt ein Preis nicht** (Gewinn unter der Regel, Preis von Lukas zu niedrig, oder Preis weit über dem Markt, sodass es kaum verkauft) → **Lukas Bescheid geben**, nicht still übernehmen.
- Koreanische Karten: Versand 0,95 € (Standardbrief).

## Einkaufspreise & Porto – Regeln von Lukas (10.12.2026)
Fehlt bei einem Verkauf EK/Porto, damit füllen (App: `ekManuell` = EK gesamt, `portoSetzen`). Unklar → Lukas fragen.
- Porto Booster: 1–2 Booster = 1,30 € (Kompaktbrief 1,10 € + Material); ab 3 Booster = 1,80 € (Großbrief).
- Porto Boxen: 7 € pro Sendung bei 1–4 Boxen.
- EK: 151C Surprises Box 25 €/Box · 151C Surprises Booster 1,50 €/Pack · 151C Journey Box 28 € · koreanische 151 Booster 7,30 €/Pack.
- Ultra Pro Penny Sleeves + Booster (bzw. Reisegefährten): EK 4,50 €, Porto 1,80 € · Essence x Care Bears: EK 5 €, Porto 3 €.
- 100er-Mix-Lots: EK wie GS-0001/GS-0002 (3,875 € / 2,695 €), Porto 2,00 € (seit 13.12.2026, automatisch über Notiz).
- Einzelkarten: noch KEINE Porto-Automatik (Lukas: ab Januar 2027 individuell klären; mind. 1 € pro Sendung).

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
