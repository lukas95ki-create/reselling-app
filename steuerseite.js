/* Reselling-Buch – Bereich „Steuer“ (Button in der Leiste): Überblick, Absetzen, Aufgaben.
 * Rechnet nichts doppelt: Zahlen kommen aus steuer.js (Topf, Voranmeldung) und app.js (EÜR).
 * Speicher wie steuer.js (Reiter „Steuer“): J:<Verkauf-ID> 26/27 Versandjahr beim Jahreswechsel · T:<Aufgabe> erledigt am · H:<Jahr> Tage im Homeoffice
 */
'use strict';

// ---------- Jahreswechsel 2026/27: für die Umsatzsteuer zählt der Versandtag ----------
// 2026 verkauft, aber erst 2027 verschickt → Umsatzsteuer 2027. Offene Pakete merkt sich die App beim ersten Laden als „27“,
// sonst gingen sie verloren, sobald der Status auf „Versendet“ springt.
const JW_AB = new Date(UST_AB - 1, 11, 10), JW_KNAPP = new Date(UST_AB - 1, 11, 28);
const jwVerkauf = v => v.datum.getFullYear() === UST_AB - 1 && v.datum >= JW_AB && aktiv(v) && v.status !== 'Unbezahlt';
function jwListe() {
  return S.d.V.filter(v => jwVerkauf(v) && (ST.d['J:' + v.id] || versandOffen(v) || (v.datum >= JW_KNAPP && /Versendet|Angekommen/.test(v.status))))
    .sort((a, b) => b.datum - a.datum);
}
async function jwMerken() {
  if (!S.d || !ustJahr(UST_AB) || new Date() < new Date(UST_AB, 0, 1)) return;
  const neu = {};
  S.d.V.filter(v => jwVerkauf(v) && versandOffen(v) && !ST.d['J:' + v.id]).forEach(v => { neu['J:' + v.id] = '27'; });
  if (Object.keys(neu).length && await steuerSpeichern(neu)) zeichnen();
}

// ---------- Homeoffice-Tagespauschale ----------
const HO_TAG = 6, HO_MAX = 1260;
const hoTage = j => (ST.d['H:' + j] || '').split(',').filter(Boolean);
const hoBetrag = j => Math.min(HO_MAX, hoTage(j).length * HO_TAG);

// ---------- Was ist absetzbar? ----------
// kat = Kategorie im Ausgaben-Dialog, ust: 'ja' meist 19 % auf der Rechnung, 'nein' keine, 'pruef' Rechnung ansehen
const ABSETZBAR = [
  { titel: 'Verpackung', text: 'Umschläge, Kartons, Polster, Klebeband, Toploader und Hüllen für den Versand', kat: 'Versandmaterial', ust: 'ja' },
  { titel: 'eBay-Shop und Rechnungen der Plattformen', text: 'Nur, was nicht schon beim Verkauf abgezogen ist, z. B. die Shop-Gebühr', kat: 'Plattform-Gebühren (Rechnung)', ust: 'ja' },
  { titel: 'Porto ohne Bestellung', text: 'Briefmarken auf Vorrat, Retouren, Einsendungen. Nicht eintragen, was schon beim Verkauf als Porto steht', kat: 'Porto (ohne Bestellung)', ust: 'pruef' },
  { titel: 'Software und KI', text: 'Claude, Bildbearbeitung, Domains, Hosting. Nutzt du es auch privat, nur den geschäftlichen Anteil', kat: 'Software / Tools', ust: 'pruef' },
  { titel: 'Cook Group und Abos', text: 'Mitgliedschaften, die du für den Einkauf oder Verkauf brauchst', kat: 'Abo / Mitgliedschaft', ust: 'pruef' },
  { titel: 'Büro und Drucker', text: 'Etiketten, Papier, Tinte, Waage. Geräte bis 800 € netto sofort voll', kat: 'Büro / Druckerbedarf', ust: 'ja' },
  { titel: 'Laptop, Handy, Computerzubehör', text: 'Computer sofort voll im Kaufjahr, ein Handy bis 800 € netto. Bei privater Mitnutzung nur der geschäftliche Anteil', kat: 'Büro / Druckerbedarf', ust: 'ja', vor: 'Gerät: ' },
  { titel: 'Internet und Handyvertrag', text: 'Nur der geschäftliche Anteil. Anteil ehrlich schätzen und kurz aufschreiben, wie du darauf kommst', kat: 'Sonstiges', ust: 'ja', vor: 'Internet/Handy, geschäftlicher Anteil ' },
  { titel: 'Fahrten und Messen', text: 'Bus- und Bahntickets zum Einkauf, zur Post oder Messe, dazu der Eintritt', kat: 'Fahrtkosten', ust: 'pruef' },
  { titel: 'Steuerberater, Gewerbeamt, Kammer', text: 'Alles rund ums Gewerbe. Die private Einkommensteuererklärung zählt hier nicht', kat: 'Gewerbe / Steuer', ust: 'pruef' },
  { titel: 'Geschäftskonto', text: 'Kontogebühren von N26, wenn das Konto nur fürs Geschäft ist', kat: 'Sonstiges', ust: 'nein', vor: 'Kontogebühren ' }
];
const USTCHIP = { ja: '<span class="chip gruen">Steuer zurück</span>', nein: '<span class="chip">keine Steuer drauf</span>', pruef: '<span class="chip gelb">Rechnung prüfen</span>' };

// ---------- Aufgaben ----------
const isoWoche = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + 3 - (x.getDay() + 6) % 7); const w1 = new Date(x.getFullYear(), 0, 4); return [x.getFullYear(), 1 + Math.round(((x - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7)]; };
function steuerAufgaben() {
  const h = new Date(), j = h.getFullYear(), [wj, w] = isoWoche(h), wk = 'w' + wj + '-' + w, an = regel();
  const vm = new Date(j, h.getMonth() - 1, 1), mk = iso(vm).slice(0, 7), mName = monatName(mk);
  const A = [];
  const neu = (gruppe, id, titel, text, frist, ziel) => A.push({ gruppe, id, titel, text, frist: frist || null, ziel, ok: ST.d['T:' + id] });
  if (an && j === UST_AB) {
    neu('einmal', 'e-jw', 'Pakete vom Jahreswechsel prüfen', 'Was hast du bis 31.12. abgegeben, was erst danach?', new Date(j, 0, 10), "steuerTab('jahreswechsel')");
    neu('einmal', 'e-privat', 'Verkäufe 2026 als privat oder gewerblich einordnen', 'Entscheidet mit, ob du wirklich über 25.000 € liegst. Nur echte Privatverkäufe zählen als privat.', new Date(j, 0, 31), "S.steuerJahr=2026;geheZu('steuer')");
    neu('einmal', 'e-fa', 'Finanzamt: Wechsel zur Umsatzsteuer melden', 'Per ELSTER-Nachricht. Gleich die Ist-Versteuerung beantragen (§ 20 UStG) und fragen, ob du monatlich oder vierteljährlich meldest.', new Date(j, 0, 31));
    neu('einmal', 'e-ustid', 'USt-IdNr. beantragen und hinterlegen', 'Beim Bundeszentralamt für Steuern, danach bei eBay und Cardmarket eintragen.', new Date(j, 0, 31));
    neu('einmal', 'e-p19', 'Hinweis „Kleinunternehmer § 19“ entfernen', 'Aus eBay-Angeboten, Cardmarket-Profil und Rechnungsvorlagen. Erst wenn feststeht, dass du wirklich wechselst.', new Date(j, 0, 31));
    neu('einmal', 'e-stb', 'Termin beim Steuerberater', 'Die Fragen dafür stehen unten auf dieser Seite.', new Date(j, 0, 31));
    neu('einmal', 'e-2025', 'Steuererklärung 2025 abgeben', 'Die normale Frist war der 31.07.2026. Schon abgegeben? Dann abhaken.', new Date(j, 0, 31), "S.steuerJahr=2025;geheZu('steuer')");
  }
  neu('woche', wk + '-belege', 'Ausgaben mit Beleg erfassen', 'Rechnung fotografieren oder als PDF anhängen.', null, "geheZu('ausgaben')");
  neu('woche', wk + '-mails', 'Einkäufe aus Mails zuordnen', 'Bestand, direkt an Kunden oder privat antippen.', null, "einkaufZeigen('mail')");
  neu('woche', wk + '-ek', 'Fehlende Einkaufspreise eintragen', 'Ohne Einkaufspreis keine Differenzbesteuerung.', null, "filterSetzen('ekfehlt')");
  neu('monat', mk + '-konto', 'Konto mit der App abgleichen · ' + mName, 'Jede geschäftliche Zahlung auf dem Konto muss in der App stehen.');
  neu('monat', mk + '-rechn', 'Rechnungen von eBay und Cardmarket sichern · ' + mName, 'PDF herunterladen und ablegen. Ohne Rechnung keine Vorsteuer.');
  if (an && mk >= UST_AB + '-01') neu('monat', mk + '-art', 'Steuerarten auf null bringen · ' + mName, 'Keine Verkäufe und Einkäufe mehr „ohne Steuerart“.', null, "geheZu('topf')");
  neu('monat', mk + '-weg', 'Steuergeld zur Seite legen · ' + mName, 'Am besten auf ein eigenes Unterkonto.', null, "geheZu('topf')");
  if (an) for (const y of [j - 1, j]) {
    if (y < UST_AB) continue;
    (turnus() === 'm' ? Array.from({ length: 12 }, (_, i) => [monatName(y + '-' + String(i + 1).padStart(2, '0')), i + 1]) : [1, 2, 3, 4].map(q => [q + '. Quartal ' + y, q * 3]))
      .forEach(([n, ende]) => neu('termin', 'ust' + y + '-' + ende, 'Umsatzsteuer-Voranmeldung ' + n, 'Über ELSTER abgeben und bezahlen. Zahlen stehen im Steuer-Topf.', ustFrist(y, ende), "geheZu('topf')"));
  }
  let est = new Date(j, 6, 31); while (est.getDay() === 0 || est.getDay() === 6) est.setDate(est.getDate() + 1);
  neu('termin', 'est' + (j - 1), 'Steuererklärung ' + (j - 1), 'Frist ohne Steuerberater. Mit Steuerberater hast du länger Zeit.', est, `S.steuerJahr=${j - 1};geheZu('steuer')`);
  return A;
}
const fristText = f => { const t = Math.round((new Date(f.getFullYear(), f.getMonth(), f.getDate()) - new Date(new Date().setHours(0, 0, 0, 0))) / 864e5); return [t, t < 0 ? 'überfällig seit ' + dt(f) : t === 0 ? 'heute fällig' : 'bis ' + dt(f)]; };
function aufgabeZeile(a) {
  const f = a.frist ? fristText(a.frist) : null;
  return `<div class="eintrag st-aufgabe ${a.ok ? 'fertig' : ''}"><label class="haken"><input type="checkbox" data-auf="${esc(a.id)}" ${a.ok ? 'checked' : ''} aria-label="${esc(a.titel)} erledigt"><span></span></label>
    <div><div class="haupt" style="white-space:normal">${esc(a.titel)}</div><div class="klein leise">${esc(a.text)}</div>
    <div class="st-fuss">${f ? `<span class="chip ${a.ok ? '' : f[0] < 0 ? 'rot' : f[0] <= 14 ? 'gelb' : ''}">${f[1]}</span>` : ''}${a.ziel && !a.ok ? `<button class="chip" onclick="${esc(a.ziel)}">Öffnen ›</button>` : ''}</div></div></div>`;
}

// ---------- Seite ----------
const ST_TABS = { ueberblick: 'Überblick', absetzen: 'Absetzen', aufgaben: 'Aufgaben' };
function steuerTab(t) { S.steuerTab = t; geheZu('finanzamt'); }
window.steuerTab = steuerTab;
function seiteFinanzamt() {
  const t = S.steuerTab || 'ueberblick';
  inhalt().innerHTML = `<h1>🏛️ Steuer</h1>
    <div class="filter keindruck"><div class="segment">${Object.entries(ST_TABS).map(([k, n]) => `<button data-stt="${k}" class="${k === t || (t === 'jahreswechsel' && k === 'ueberblick') ? 'aktiv' : ''}">${n}</button>`).join('')}</div></div>
    ${ST.lokal ? '<div class="hinweis klein">Der Steuer-Speicher ist gerade nicht erreichbar. Eingaben gelten nur auf diesem Gerät.</div>' : ''}
    ${({ ueberblick: tabUeberblick, absetzen: tabAbsetzen, aufgaben: tabAufgaben, jahreswechsel: tabJahreswechsel })[t]()}
    <p class="leise klein">Rechenhilfe aus deinen Daten, keine Steuerberatung.</p>`;
  const neu = async (e, m) => { const y = window.scrollY; if (await steuerSpeichern(e, m)) { seiteFinanzamt(); window.scrollTo(0, y); } };
  document.querySelectorAll('[data-stt]').forEach(b => b.onclick = () => steuerTab(b.dataset.stt));
  document.querySelectorAll('[data-auf]').forEach(c => c.onchange = async () => { c.disabled = true; if (!await steuerSpeichern({ ['T:' + c.dataset.auf]: c.checked ? iso() : '' })) c.checked = !c.checked; const y = window.scrollY; seiteFinanzamt(); window.scrollTo(0, y); });
  document.querySelectorAll('[data-jw]').forEach(b => b.onclick = () => neu({ ['J:' + b.dataset.jw.slice(0, -3)]: b.dataset.jw.slice(-2) }, 'Gespeichert'));
  document.querySelectorAll('[data-abs]').forEach(b => b.onclick = () => { const a = ABSETZBAR[Number(b.dataset.abs)]; ausgabeDialog({ kategorie: a.kat, beschreibung: a.vor || '' }); });
  const ho = $('#hoSp'); if (ho) ho.onclick = () => {
    const d = $('#hoTag').value, j = d.slice(0, 4); if (!d) return toast('Bitte einen Tag wählen.');
    const T = new Set(hoTage(j)), k = d.slice(5); if (T.has(k)) T.delete(k); else T.add(k);
    neu({ ['H:' + j]: [...T].sort().join(',') }, T.has(k) ? 'Tag eingetragen' : 'Tag entfernt');
  };
}

const stKarte = (ic, titel, text, klick) => `<button class="st-link" onclick="${klick}"><span class="ic">${ic}</span><span><b>${titel} ›</b><span class="klein leise">${text}</span></span></button>`;

function tabUeberblick() {
  const j = new Date().getFullYear(), an = ustJahr(j), t = an ? steuerTopf(j) : null, e = euer(j);
  const jw = an && j === UST_AB ? jwListe() : [], jw27 = jw.filter(v => ST.d['J:' + v.id] === '27'), jwOffen = jw.filter(v => !ST.d['J:' + v.id]);
  const unklar = S.d.V.filter(v => v.st && !v.st.klar).length, ohneArt = S.d.E.filter(x => gueltig(x) && x.quelle !== 'Übernahme' && !ST.d['E:' + x.nr]).length;
  const imJ = x => gueltig(x) && x.datum && x.datum.getFullYear() === j, ohneBeleg = S.d.E.filter(x => imJ(x) && !x.beleg).length + S.d.A.filter(x => imJ(x) && !x.beleg).length;
  const mails = mailEinkaeufe().length;
  const auf = steuerAufgaben().filter(a => !a.ok && a.frist && fristText(a.frist)[0] <= 45).sort((a, b) => a.frist - b.frist);
  const zu = [
    [jwOffen.length, 'Pakete: 2026 oder 2027 verschickt?', "steuerTab('jahreswechsel')"], [unklar, 'Verkäufe ohne Steuerart', "geheZu('topf')"],
    [ohneArt, 'Einkäufe ohne Steuerart', "geheZu('topf')"], [mails, 'Einkäufe aus Mails zuordnen', "einkaufZeigen('mail')"], [ohneBeleg, 'Buchungen ohne Beleg ' + j, "geheZu('ausgaben')"]
  ].filter(x => x[0]);
  return `${an ? `<div class="hero klickbar" style="padding:18px 20px" onclick="geheZu('topf')">
      <div class="label">${t.offen >= 0 ? 'Jetzt noch weglegen' : 'Zu viel weggelegt'} · ${j} ›</div><div class="gross" style="font-size:34px">${eur(Math.abs(t.offen))}</div>
      <div class="reihe-h"><div class="pille"><div class="k">Umsatzsteuer</div><div class="w">${eur(t.zahllast)}</div></div>
        <div class="pille"><div class="k">Einkommensteuer ca.</div><div class="w">${eur(t.est)}</div></div>
        <div class="pille"><div class="k">schon weggelegt</div><div class="w">${eur(t.weg)}</div></div></div></div>
      ${t.ohneGewinn ? `<p class="leise klein">Bei ${t.ohneGewinn} Verkäufen fehlen Einkaufspreis oder Porto. Ihr Gewinn ist in der Einkommensteuer noch nicht drin.</p>` : ''}` : ''}
    ${jw.length ? `<div class="karte klickbar" style="margin-top:14px" onclick="steuerTab('jahreswechsel')"><div class="karte-kopf"><h3>📦 Jahreswechsel: 2026 verkauft, 2027 verschickt ›</h3></div>
      <div><b>${jw27.length} ${jw27.length === 1 ? 'Verkauf' : 'Verkäufe'}, zusammen ${eur(r2(jw27.reduce((s, v) => s + umsatzVon(v), 0)))}</b>, ${jw27.length === 1 ? 'zählt' : 'zählen'} für 2027. Umsatzsteuer darauf: <b>${eur(r2(jw27.reduce((s, v) => s + (v.st ? v.st.ust : 0), 0)))}</b>.</div>
      <div class="klein leise">Schon oben eingerechnet. Hast du etwas bis 31.12. abgegeben, kannst du es hier ändern.</div></div>` : ''}
    ${grenzeKarte()}
    ${zu.length ? `<h2>Das fehlt noch</h2><div class="st-fehlt">${zu.map(x => `<button onclick="${x[2]}"><b>${x[0]}</b><span>${x[1]}</span><span aria-hidden="true">›</span></button>`).join('')}</div>` : '<div class="hinweis klein">✓ Alles zugeordnet, nichts offen.</div>'}
    ${auf.length ? `<h2>Als Nächstes</h2><div class="liste">${auf.slice(0, 3).map(aufgabeZeile).join('')}</div><p class="klein"><a href="#" onclick="steuerTab('aufgaben');return false">Alle Aufgaben →</a></p>` : ''}
    <h2>Mehr</h2><div class="st-links">
      ${stKarte('🏦', 'Steuer-Topf', 'Voranmeldung, Steuerarten, Einstellungen', "geheZu('topf')")}
      ${stKarte('🧾', 'Ausgaben', j + ' erfasst: ' + eur(r2(Object.values(e.sonst).reduce((s, x) => s + x, 0))), "geheZu('ausgaben')")}
      ${stKarte('📝', 'Steuererklärung', 'Checkliste und Werte für ELSTER', "geheZu('steuer')")}
      ${stKarte('📊', 'Gewinn fürs Finanzamt', j + ' bisher: ' + eur(e.ergebnis), "S.jahr=" + j + ";geheZu('berichte')")}</div>`;
}

// Liegt 2026 wirklich über der Grenze? Hängt daran, was privat war.
function grenzeKarte() {
  const j = new Date().getFullYear(); if (j !== UST_AB || !regel()) return '';
  const V = S.d.V.filter(v => v.datum.getFullYear() === j - 1 && aktiv(v) && v.status !== 'Unbezahlt'), u = r2(V.reduce((s, v) => s + umsatzVon(v), 0)), g = jahresZiel(), d = r2(u - g);
  const offen = V.filter(v => privatKandidat(v) && !S.d.privatGeprueft.has(v.id)), so = r2(offen.reduce((s, v) => s + umsatzVon(v), 0));
  return `<div class="karte" style="margin-top:14px"><div class="karte-kopf"><h3>Umsatz ${j - 1} und die ${eur(g).replace(',00', '')}-Grenze</h3><span class="status ${d > 0 ? 'warn' : 'gut'}">${d > 0 ? '⚠ ' + eur(d) + ' drüber' : '✓ darunter'}</span></div>
    <div style="font-size:22px;font-weight:800">${eur(u)}</div>
    <div class="klein">${d > 0 ? `Damit zahlst du ab ${j} Umsatzsteuer.` : `So gerechnet könntest du ${j} Kleinunternehmer bleiben. Vorher vom Steuerberater bestätigen lassen.`}
    ${offen.length ? ` Noch nicht entschieden ist, ob <b>${offen.length} Verkäufe (zusammen ${eur(so)})</b> privat oder gewerblich waren.${d > 0 && so > d ? ` Waren davon mehr als ${eur(d)} wirklich privat, bleibst du unter der Grenze.` : ''}` : ''}</div>
    <div class="klein leise" style="margin-top:6px">Einnahmen, die nicht in der App stehen (z. B. eigene Rechnungen), kommen noch dazu.</div></div>`;
}

function tabJahreswechsel() {
  const L = jwListe();
  return `<p class="klein"><a href="#" onclick="steuerTab('ueberblick');return false">← Überblick</a></p><h2 style="margin-top:0">2026 verkauft, wann verschickt?</h2>
    <p class="klein">Für die Umsatzsteuer zählt der Tag, an dem du das Paket abgegeben hast. Bis 31.12.2026 abgegeben: keine Umsatzsteuer. Ab 01.01.2027: Umsatzsteuer. Heb für Dezember den Einlieferungsbeleg auf.</p>
    <div class="liste">${L.map(v => { const w = ST.d['J:' + v.id]; return `<div class="eintrag" style="grid-template-columns:1fr auto"><div class="haupt" style="white-space:normal">${esc(v.artikel)}</div><div class="rechts">${eur(umsatzVon(v))}</div>
      <div class="unter" style="grid-column:1/-1"><span>${dt(v.datum)}</span><span>${esc(kontoName(v))}</span><span>${esc(v.status)}</span>${w === '27' && v.st ? `<span>Steuer ${eur(v.st.ust)} (${steuerArtText(v.st)}${v.st.klar ? '' : ', unklar'})</span>` : ''}${w ? '' : '<span class="chip gelb">bitte wählen</span>'}</div>
      <div class="segment" style="grid-column:1/-1;margin-top:8px"><button data-jw="${esc(v.id)}|26" class="${w === '26' ? 'aktiv' : ''}">bis 31.12.2026</button><button data-jw="${esc(v.id)}|27" class="${w === '27' ? 'aktiv' : ''}">erst 2027</button></div></div>`; }).join('') || '<div class="leer">Keine Verkäufe vom Jahreswechsel.</div>'}</div>`;
}

function tabAbsetzen() {
  const j = new Date().getFullYear(), e = euer(j), T = hoTage(j), heute = iso();
  const auto = (titel, text, betrag) => `<tr><td style="white-space:normal"><b>${titel}</b><div class="klein leise">${text}</div></td><td>${eur(betrag)}</td></tr>`;
  const mehrfach = k => ABSETZBAR.filter(a => a.kat === k).length > 1;
  return `<p>Absetzbar ist alles, was du fürs Geschäft bezahlst und belegen kannst. Es senkt deinen Gewinn. Steht Umsatzsteuer auf der Rechnung, bekommst du sie ab ${UST_AB} zusätzlich zurück.</p>
    <h2>Läuft automatisch · ${j}</h2><div class="karte"><table>
      ${auto('Ware', 'Alles, was du unter „Einkauf“ erfasst', e.ware)}${auto('Verkaufsgebühren', 'eBay und Cardmarket, auch eBay-Anzeigen', e.gebuehren)}${auto('Versandlabels und Porto', 'Steht direkt beim jeweiligen Verkauf', e.porto)}</table></div>
    <h2>Selbst eintragen · ${j}</h2><div class="liste">${ABSETZBAR.map((a, i) => `<div class="eintrag" style="grid-template-columns:1fr auto"><div><div class="haupt" style="white-space:normal">${a.titel}</div>
      <div class="klein leise">${a.text}</div><div class="st-fuss">${USTCHIP[a.ust]}${e.sonst[a.kat] ? `<span class="chip">${mehrfach(a.kat) ? esc(a.kat) + ': ' : ''}${eur(r2(e.sonst[a.kat]))} erfasst</span>` : ''}</div></div>
      <button class="knopf klein zwei" data-abs="${i}" aria-label="${a.titel} erfassen">+ Erfassen</button></div>`).join('')}</div>
    <p class="leise klein">„Rechnung prüfen“: Nur mit ausgewiesener Umsatzsteuer gibt es etwas zurück. Briefmarken haben keine. Bei Firmen aus dem Ausland, die „Reverse Charge“ oder 0 % berechnen, wähle beim Erfassen „Ausland ohne USt“.</p>
    <h2>Arbeiten von zu Hause</h2><div class="karte"><div><b>${T.length} Tage · ${eur(hoBetrag(j))}</b> <span class="leise klein">von höchstens ${eur(HO_MAX).replace(',00', '')} im Jahr</span></div>
      <div class="klein leise">6 € für jeden Tag, an dem du überwiegend zu Hause arbeitest. Pro Tag nur einmal, auch wenn du mehrere Jobs hast. An Tagen, an denen du hauptsächlich auswärts arbeitest, gilt sie normalerweise nicht.</div>
      <label>Tag</label><input type="date" id="hoTag" value="${heute}" max="${heute}"><div class="knopfleiste"><button class="knopf klein" id="hoSp">Tag ein- oder austragen</button></div></div>
    <h2>Nicht absetzbar</h2><div class="karte klein"><ul style="margin:0;padding-left:18px;line-height:1.7"><li>Karten und Sealed für deine private Sammlung</li><li>Alltagskleidung, normales Essen, private Abos</li><li>Bußgelder und die Einkommensteuer selbst</li><li>Alles ohne Beleg (Kleines notfalls mit Eigenbeleg: Datum, Betrag, wofür, Unterschrift)</li></ul></div>`;
}

function tabAufgaben() {
  const A = steuerAufgaben(), heute = new Date();
  const g = (k, titel, f) => { const L = A.filter(a => a.gruppe === k && (!f || f(a))); return L.length ? `<h2>${titel}</h2><div class="liste">${L.map(aufgabeZeile).join('')}</div>` : ''; };
  return `${g('einmal', 'Einmalig zum Start ' + UST_AB)}${g('woche', 'Diese Woche')}${g('monat', 'Monatsabschluss')}${g('termin', 'Termine', a => !a.ok || a.frist > heute)}
    <h2>So machst du es jedes Mal richtig</h2><div class="karte klein"><ul style="margin:0;padding-left:18px;line-height:1.7">
      <li><b>Kauf beim Händler:</b> Rechnung auf deinen Namen mit Umsatzsteuer verlangen und anhängen. Steuerart „Rechnung 19 %“.</li>
      <li><b>Kauf von Privat:</b> Name, Anschrift, Datum, Artikel und Preis festhalten, am besten mit Screenshot von Anzeige und Zahlung. Steuerart „Differenz“.</li>
      <li><b>Import, z. B. AliExpress:</b> Steuerart „Import“. Beim Verkauf fallen volle 19 % an.</li>
      <li><b>Verkauf mit Differenz:</b> Auf die Rechnung gehört „Gebrauchtgegenstände/Sonderregelung“, aber kein Steuerbetrag.</li>
      <li><b>Privat und Geschäft trennen:</b> Geschäftliches nur über das Geschäftskonto. Privates nie über die gewerblichen Konten verkaufen.</li>
      <li><b>Belege</b> 8 Jahre aufheben, digital reicht.</li></ul></div>
    <h2>Fragen für den Steuerberater</h2><div class="karte klein"><ol style="margin:0;padding-left:18px;line-height:1.7">
      <li>Liege ich ${UST_AB - 1} über 25.000 €, und welche Cardmarket-Verkäufe zählen als privat?</li>
      <li>Sind die Pakete vom Jahreswechsel in der App richtig zugeordnet?</li>
      <li>Kann ich für Karten aus meiner alten Sammlung, die ich jetzt gewerblich verkaufe, die Differenzbesteuerung nutzen? Welcher Einkaufspreis gilt ohne Beleg?</li>
      <li>Muss ich bei Verkäufen an Privatkunden im EU-Ausland etwas beachten (Grenze 10.000 € im Jahr)?</li>
      <li>Muss ich monatlich oder vierteljährlich melden, und lohnt sich die Ist-Versteuerung?</li></ol></div>`;
}
