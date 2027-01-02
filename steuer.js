/* Reselling-Buch – Umsatzsteuer ab 2027 (Regelbesteuerung + Differenzbesteuerung § 25a UStG), Steuer-Topf, Einkäufe aus Mails.
 * Speicher: Reiter „Steuer“ der Google-Tabelle über api('steuerListe') / api('steuerSetzen'). Kennt das Script die Aktion
 * nicht (andere Nutzer mit alter Vorlage), liegt alles nur auf diesem Gerät (localStorage rb_steuer).
 * Wird vor app.js geladen; nutzt dessen Hilfen erst beim Aufruf.
 */
'use strict';
const UST_AB = 2027, UST = 19 / 119;
const ST = { d: {}, lokal: false };
try { ST.d = JSON.parse(localStorage.getItem('rb_steuer') || '{}') || {}; } catch (e) { ST.d = {}; }

const HERKUNFT = {
  r: { kurz: 'Rechnung 19 %', lang: 'Händler, Rechnung mit 19 % USt', info: 'Verkauf 19 %, Vorsteuer holst du dir zurück', farbe: 'gruen' },
  p: { kurz: 'Differenz', lang: 'Privat / Kleinunternehmer / Händler mit § 25a', info: 'Differenzbesteuerung: Steuer nur auf den Aufschlag', farbe: 'gruen' },
  i: { kurz: 'Import / keine Rechnung', lang: 'Import oder keine richtige Rechnung', info: 'Verkauf 19 %, keine Vorsteuer', farbe: '' }
};

async function steuerLaden() {
  try {
    ST.d = (await api('steuerListe')).daten || {}; ST.lokal = false;
  } catch (e) {
    if (!/Unbekannte Aktion/.test(String(e.message))) throw e;
    ST.lokal = true;
  }
  steuerMerken();
}
function steuerMerken() { try { localStorage.setItem('rb_steuer', JSON.stringify(ST.d)); } catch (e) { /* egal */ } }
async function steuerSpeichern(eintraege, meldung) {
  try {
    document.body.style.cursor = 'progress';
    if (ST.lokal) Object.entries(eintraege).forEach(([k, w]) => { if (w === '' || w === null) delete ST.d[k]; else ST.d[k] = String(w); });
    else ST.d = (await api('steuerSetzen', { eintraege })).ergebnis;
    steuerMerken(); steuerAnwenden();
    if (meldung) toast(meldung);
    return true;
  } catch (e) { toast('Nicht gespeichert: ' + e.message); return false; }
  finally { document.body.style.cursor = ''; }
}

// Regelbesteuerung oder Kleinunternehmer? Einstellung gewinnt; sonst: eBay-Händler oder ein Jahr über der Grenze → Regelbesteuerung.
function regel() {
  if (ST.d['cfg:modus']) return ST.d['cfg:modus'] === 'regel';
  if (!S.d) return true;
  if (S.d.V.some(v => v.plattform === 'eBay')) return true;
  const j = {}; S.d.V.filter(aktiv).forEach(v => { const k = v.datum.getFullYear(); j[k] = (j[k] || 0) + umsatzVon(v); });
  return Object.values(j).some(u => u > (S.d.e.grenzeVorjahr || 25000));
}
const ustJahr = j => j >= UST_AB && regel();
const estSatz = () => { const n = Number(ST.d['cfg:est']); return ST.d['cfg:est'] !== undefined && isFinite(n) ? n : 25; };
const turnus = () => ST.d['cfg:turnus'] === 'm' ? 'm' : 'q';

const herkunftArtikel = id => {
  if (ST.d['A:' + id]) return ST.d['A:' + id];
  const b = S.d.B.find(x => x.id === id);
  if (b) return ST.d['E:' + b.nr] || '';
  return /^G[KS]-/.test(id) ? (ST.d['cfg:karten'] || '') : '';
};

// Jahreswechsel: 2026 verkauft, aber erst 2027 verschickt (J:<ID> = 27) → zählt für die Umsatzsteuer als Januar 2027
const jwSpaet = v => ST.d['J:' + v.id] === '27' && v.datum.getFullYear() === UST_AB - 1;
const steuerDatum = v => jwSpaet(v) ? new Date(UST_AB, 0, 1, 12) : v.datum;

/* Umsatzsteuer eines Verkaufs. probe = auch für Verkäufe vor 2027 rechnen (Testlauf).
 * → null (keine USt) oder { ust, basis (netto), art: '19' | '25a' | 'gemischt', klar, grund, vstEk, vstGeb } */
function verkaufSteuer(v, probe) {
  if (!aktiv(v) || v.status === 'Unbezahlt') return null;
  if (!probe && !ustJahr(steuerDatum(v).getFullYear())) return null;
  const brutto = Math.max(0, umsatzVon(v)), hand = v.rechnung ? (v.rechnung === '25a' ? '25a' : '19') : ST.d['V:' + v.id];
  let teile;
  const z = S.d.Z.filter(x => x.verkaufId === v.id && x.menge > 0 && x.artikelId);
  if (hand) teile = [{ h: hand === '25a' ? 'p' : 'i', anteil: 1, ek: v.ek }];
  else if (z.length) {
    const sEk = z.reduce((s, x) => s + x.ek, 0), sM = z.reduce((s, x) => s + x.menge, 0);
    teile = z.map(x => {
      const b = S.d.B.find(y => y.id === x.artikelId), anteil = sEk ? x.ek / sEk : x.menge / sM;
      return { h: herkunftArtikel(x.artikelId), anteil, ek: v.ek === null ? null : v.ek * anteil, neu: !!(b && b.datum && b.datum.getFullYear() >= UST_AB) };
    });
  } else teile = [{ h: '', anteil: 1, ek: v.ek }];
  let ust = 0, klar = true, grund = '', vstEk = 0, b19 = 0; const arten = new Set();
  teile.forEach(t => {
    const b = brutto * t.anteil;
    if (t.h === 'p' && t.ek !== null) { arten.add('25a'); ust += Math.max(0, b - t.ek) * UST; return; }
    if (t.h === 'p') { klar = false; grund = 'Einkaufspreis fehlt – ohne ihn keine Differenzbesteuerung'; }
    if (!t.h) { klar = false; grund = grund || 'Herkunft der Ware unklar'; }
    arten.add('19'); ust += b * UST; b19 += b;
    if (t.h === 'r' && t.neu && t.ek !== null) vstEk += t.ek * UST;
  });
  ust = r2(ust);
  return { ust, basis: ust / 0.19, art: arten.size > 1 ? 'gemischt' : [...arten][0], klar, grund, b19: r2(b19), vstEk: r2(vstEk), vstGeb: jwSpaet(v) ? 0 : r2((v.gebuehren || 0) * UST) };   // Gebühren aus 2026: keine Vorsteuer
}

// Gewinn aller Verkäufe ab 2027 nach Umsatzsteuer rechnen (Rohwert der Tabelle bleibt in gewinnRoh)
function steuerAnwenden() {
  if (!S.d) return;
  S.d.V = S.d.V.filter(v => !v.rechnung).concat(reVerkaeufe());   // bezahlte eigene Rechnungen zählen wie Verkäufe
  S.d.E.forEach(e => { e.privatKauf = ST.d['W:' + e.nr] === 'p'; });
  S.d.V.forEach(v => {
    if (v.gewinnRoh === undefined) v.gewinnRoh = v.gewinn;
    v.st = verkaufSteuer(v);
    v.gewinn = v.gewinnRoh === null || !v.st ? v.gewinnRoh : r2(v.gewinnRoh - v.st.ust + v.st.vstGeb + v.st.vstEk);
  });
}
const vstEinkauf = e => gueltig(e) && e.datum && ustJahr(e.datum.getFullYear()) && ST.d['E:' + e.nr] === 'r' ? r2(e.gesamt * UST) : 0;
const vstAusgabe = a => gueltig(a) && a.datum && ustJahr(a.datum.getFullYear()) && ST.d['X:' + a.nr] === 'r' ? r2(a.betrag * UST) : 0;

// Ausland ohne USt (§ 13b): Steuer schuldest du, bekommst sie aber gleich als Vorsteuer zurück → 0 €, muss nur gemeldet werden
const rcAusgabe = a => gueltig(a) && a.datum && ustJahr(a.datum.getFullYear()) && ST.d['X:' + a.nr] === 'a';

/* Summen für eine Liste von Monaten ['2027-01', …] */
function steuerSumme(keys, probe) {
  const imM = d => d && keys.includes(iso(d).slice(0, 7));
  const o = { n: 0, ust19: 0, ust25: 0, basis: 0, vstWare: 0, vstGeb: 0, vstAus: 0, rc: 0, ustAlt: 0, unklar: 0, gewinn: 0, ohneGewinn: 0 };
  S.d.V.filter(v => imM(probe ? v.datum : steuerDatum(v))).forEach(v => {
    const s = probe ? verkaufSteuer(v, true) : v.st; if (!s) return;
    o.n++; if (s.art === '25a') o.ust25 += s.ust; else o.ust19 += s.ust;
    o.vstGeb += s.vstGeb; if (!s.klar) o.unklar++;
    if (!probe && jwSpaet(v)) { o.ustAlt += s.ust; o.gewinn -= s.ust; return; }   // Gewinn selbst gehört zu 2026
    const g = v.gewinnRoh === null ? null : v.gewinnRoh - s.ust + s.vstGeb + s.vstEk;
    if (g === null) o.ohneGewinn++; else o.gewinn += g;
  });
  if (!probe) {
    S.d.E.filter(e => imM(e.datum)).forEach(e => { o.vstWare += vstEinkauf(e); });
    S.d.A.filter(a => gueltig(a) && imM(a.datum)).forEach(a => { const x = vstAusgabe(a); o.vstAus += x; o.gewinn -= a.betrag - x; if (rcAusgabe(a)) o.rc += a.betrag; });
  }
  o.ust = r2(o.ust19 + o.ust25); o.basis = r2(o.ust / 0.19);
  o.vst = r2(o.vstWare + o.vstGeb + o.vstAus); o.zahllast = r2(o.ust - o.vst);
  ['ust19', 'ust25', 'vstWare', 'vstGeb', 'vstAus', 'rc', 'ustAlt', 'gewinn'].forEach(k => { o[k] = r2(o[k]); });
  o.est = r2(Math.max(0, o.gewinn) * estSatz() / 100);
  return o;
}
const jahrKeys = (j, bis) => Array.from({ length: 12 }, (_, i) => j + '-' + String(i + 1).padStart(2, '0')).filter(k => !bis || k <= bis);
function steuerTopf(j) {
  const s = steuerSumme(jahrKeys(j)), weg = Number(ST.d['weg:' + j] || 0);
  s.soll = r2(s.zahllast + r2(Math.max(0, s.gewinn) * estSatz() / 100)); s.weg = weg; s.offen = r2(s.soll - weg);
  return s;
}
// Abgabefrist: 10. des Folgemonats nach dem Zeitraum, am Wochenende der nächste Montag
function ustFrist(j, letzterMonat) {
  const d = new Date(j, letzterMonat, 10);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}
const HERKUNFT_WAHL = w => `<option value="">– bitte wählen –</option>` + Object.entries(HERKUNFT).map(([k, h]) => `<option value="${k}" ${k === w ? 'selected' : ''}>${h.lang}</option>`).join('');
const herkunftChip = h => HERKUNFT[h] ? `<span class="chip ${HERKUNFT[h].farbe}">${HERKUNFT[h].kurz}</span>` : '<span class="chip gelb">Steuerart fehlt</span>';
const steuerArtText = s => s.art === '25a' ? 'Differenz § 25a' : s.art === 'gemischt' ? 'gemischt' : 'normal 19 %';

// ---------- Karte auf der Startseite ----------
function steuerKarte() {
  const j = new Date().getFullYear();
  if (!ustJahr(j)) return `<div class="karte klickbar" onclick="geheZu('topf')"><div class="karte-kopf"><h3>🏦 Steuer-Topf</h3><span class="chip">ab 01.01.${UST_AB}</span></div>
    <div class="klein">Ab ${UST_AB} rechnet die App bei jedem Verkauf die Umsatzsteuer aus und zeigt, wie viel du weglegen musst. ›</div></div>`;
  const t = steuerTopf(j);
  return `<div class="karte klickbar" onclick="geheZu('topf')"><div class="karte-kopf"><h3>🏦 Steuer-Topf ${j}</h3><span class="status ${t.offen > 0 ? 'warn' : 'gut'}">${t.offen > 0 ? '⚠ weglegen' : '✓ alles weggelegt'}</span></div>
    <div style="font-size:22px;font-weight:800">${eur(Math.max(0, t.offen))} <span class="leise" style="font-size:14px;font-weight:600">noch weglegen</span></div>
    <div class="klein leise">Umsatzsteuer ${eur(t.zahllast)} · Einkommensteuer-Rücklage ${eur(t.est)} · schon weggelegt ${eur(t.weg)}</div>
    ${t.unklar ? `<div class="klein"><b class="warn-text">${t.unklar} Verkäufe ohne Steuerart</b> (vorsichtig mit 19 % gerechnet)</div>` : ''}</div>`;
}

// ---------- Seite: Steuer-Topf ----------
function seiteTopf() {
  const heute = new Date(), hj = heute.getFullYear(), j = Math.max(UST_AB, S.topfJahr || hj), start = hj >= UST_AB;
  const jahre = []; for (let x = UST_AB; x <= Math.max(UST_AB, hj); x++) jahre.push(x);
  const an = regel(), t = steuerTopf(j), probe = !start && an ? steuerSumme([iso().slice(0, 7)], true) : null;
  const zeitraeume = turnus() === 'm' ? jahrKeys(j).map((k, i) => ({ name: monatName(k), keys: [k], ende: i + 1 }))
    : [0, 1, 2, 3].map(q => ({ name: (q + 1) + '. Quartal', keys: jahrKeys(j).slice(q * 3, q * 3 + 3), ende: q * 3 + 3 }));
  const Z = zeitraeume.filter(z => z.keys[0] <= iso().slice(0, 7)).map(z => Object.assign(z, { s: steuerSumme(z.keys) }));
  const unklar = S.d.V.filter(v => v.st && !v.st.klar).sort((a, b) => b.datum - a.datum);
  const ohneArt = S.d.E.filter(e => gueltig(e) && e.quelle !== 'Übernahme' && !ST.d['E:' + e.nr]).sort((a, b) => b.datum - a.datum);
  const kachel = (w, txt, was) => `<div class="kachel klickbar" onclick="topfPosten('${was}',${j})"><div class="wert">${w}</div><div class="text">${txt} ›</div></div>`;
  inhalt().innerHTML = `
    <p class="klein keindruck" style="margin:0"><a href="#" onclick="geheZu('finanzamt');return false">← Steuer</a></p><h1>🏦 Steuer-Topf</h1>
    ${ST.lokal ? '<div class="hinweis klein">Das Google-Script kennt den Steuer-Speicher noch nicht. Eingaben auf dieser Seite gelten nur auf diesem Gerät.</div>' : ''}
    ${!an ? `<div class="hinweis">Eingestellt ist <b>Kleinunternehmer</b>: keine Umsatzsteuer. Ändern unten bei „Einstellungen“.</div>` : ''}
    ${jahre.length > 1 ? `<div class="filter keindruck"><div class="segment">${jahre.map(x => `<button data-tj="${x}" class="${x === j ? 'aktiv' : ''}">${x}</button>`).join('')}</div></div>` : ''}
    ${an && start ? `<div class="hero" style="padding:18px 20px">
      <div class="label">${t.offen >= 0 ? 'Jetzt noch weglegen' : 'Zu viel weggelegt'}</div>
      <div class="gross" style="font-size:34px">${eur(Math.abs(t.offen))}</div>
      <div class="reihe-h">
        <div class="pille"><div class="k">Umsatzsteuer</div><div class="w">${eur(t.zahllast)}</div></div>
        <div class="pille"><div class="k">Einkommensteuer ca. ${estSatz()} %</div><div class="w">${eur(t.est)}</div></div>
        <div class="pille"><div class="k">schon weggelegt</div><div class="w">${eur(t.weg)}</div></div>
      </div></div>
      <div class="knopfleiste keindruck">${t.offen > 0 ? `<button class="knopf" id="tWeg">✓ ${eur(t.offen)} weggelegt</button>` : ''}<button class="knopf zwei" id="tWegAendern">Betrag ändern</button></div>
      <p class="leise klein">Alles ist fürs ganze Jahr ${j} zusammengezählt. Zahlst du ans Finanzamt, nimm das Geld aus dem Topf und lass „weggelegt“ stehen.</p>
      <div class="kacheln mini">
        ${kachel(eur(t.ust19), 'USt normal 19 %', 'ust19')}${kachel(eur(t.ust25), 'USt Differenz § 25a', 'ust25')}
        ${kachel('− ' + eur(t.vstWare), 'Vorsteuer Ware', 'vstWare')}${kachel('− ' + eur(t.vstGeb), 'Vorsteuer eBay/Cardmarket', 'vstGeb')}${kachel('− ' + eur(t.vstAus), 'Vorsteuer Ausgaben', 'vstAus')}
      </div>` : ''}
    ${probe ? `<div class="hero" style="padding:18px 20px"><div class="label">Testlauf: Wenn die Regeln schon im ${heute.toLocaleDateString('de-DE', { month: 'long' })} gelten würden</div>
      <div class="gross" style="font-size:34px">${eur(probe.zahllast)}</div>
      <div class="reihe-h"><div class="pille"><div class="k">USt aus ${probe.n} Verkäufen</div><div class="w">${eur(probe.ust)}</div></div>
        <div class="pille"><div class="k">Vorsteuer Gebühren</div><div class="w">− ${eur(probe.vstGeb)}</div></div>
        <div class="pille"><div class="k">ohne Steuerart</div><div class="w">${probe.unklar}</div></div></div></div>
      <p class="leise klein">Nur zur Orientierung: Für 2026 zahlst du keine Umsatzsteuer. Verkäufe ohne Steuerart sind mit vollen 19 % gerechnet, deshalb ist der Wert eher zu hoch. Ab 01.01.${UST_AB} zählt es echt.</p>` : ''}

    ${an && Z.length ? `<h2>Umsatzsteuer-Voranmeldung ${j}</h2>
    <div class="karte tabelle-scroll"><table><tr><th>Zeitraum</th><th>Umsätze 19 % netto (Kz 81)</th><th>Steuer</th><th>Vorsteuer (Kz 66)</th><th>ans Finanzamt</th><th>Frist</th></tr>
      ${Z.map(z => `<tr><td>${z.name}</td><td>${eur(z.s.basis)}</td><td>${eur(z.s.ust)}</td><td>${eur(z.s.vst)}</td><td><b>${eur(z.s.zahllast)}</b></td><td>${dt(ustFrist(j, z.ende))}</td></tr>`).join('')}
    </table></div>
    <p class="leise klein">Bei Differenzbesteuerung steht in „netto“ nur der Aufschlag ohne Steuer. Werte vor der Abgabe mit den Belegen vergleichen, Vorsteuer gibt es nur mit richtiger Rechnung.${Z.some(z => z.s.rc) ? '<br><b>Zusätzlich melden, Ausland ohne USt (§ 13b):</b> ' + Z.filter(z => z.s.rc).map(z => `${z.name}: ${eur(z.s.rc)} netto, Steuer ${eur(r2(z.s.rc * 0.19))}, gleich hohe Vorsteuer (Kz 67)`).join(' · ') + '. Firma in der EU: Kz 46/47, sonst Kz 84/85. Zu zahlen ist dafür nichts.' : ''}${Z.some(z => z.s.ustAlt) ? '<br>Enthalten sind Verkäufe aus ' + (UST_AB - 1) + ', die erst ' + UST_AB + ' verschickt wurden. <a href="#" onclick="steuerTab(\'jahreswechsel\');return false">Ansehen ›</a>' : ''}</p>` : ''}

    ${unklar.length ? `<h2>Verkäufe ohne Steuerart <span class="chip gelb">${unklar.length}</span></h2>
      <p class="leise klein" style="margin-top:-6px">Bis du wählst, rechnet die App mit 19 % vom ganzen Preis.</p>
      <div class="liste">${unklar.slice(0, 40).map(v => `<div class="eintrag" style="grid-template-columns:1fr auto"><div class="haupt">${esc(v.artikel)}</div><div class="rechts">${eur(umsatzVon(v))}</div>
        <div class="unter" style="grid-column:1/-1"><span>${dt(v.datum)}</span><span>${esc(v.st.grund)}</span>
        <button class="chip" data-vst="${esc(v.id)}|19">19 %</button>${v.ek !== null ? `<button class="chip" data-vst="${esc(v.id)}|25a">Differenz</button>` : `<button class="chip" data-zuordnen="${esc(v.id)}">EK eintragen</button>`}</div></div>`).join('')}</div>` : ''}

    ${ohneArt.length ? `<h2>Einkäufe ohne Steuerart <span class="chip gelb">${ohneArt.length}</span></h2>
      <div class="liste">${ohneArt.slice(0, 40).map(e => `<div class="eintrag" style="grid-template-columns:1fr auto"><div class="haupt">${esc(e.positionen)}</div><div class="rechts">${eur(e.gesamt)}</div>
        <div class="unter" style="grid-column:1/-1"><span>${dt(e.datum)}</span><span>${esc(e.haendler)}</span></div>
        <div style="grid-column:1/-1"><select data-eart="${esc(e.nr)}">${HERKUNFT_WAHL('')}</select></div></div>`).join('')}</div>` : ''}

    <h2>Welche Steuerart wann?</h2>
    <div class="karte klein" style="line-height:1.6">
      <b>Differenz (§ 25a):</b> Ware in der EU von Privat, von einem Kleinunternehmer oder von einem Händler mit Differenzbesteuerung gekauft. Du zahlst nur auf den Aufschlag: (Verkauf − Einkauf) × 19 ÷ 119. Einkaufspreis und Verkäufer musst du belegen können.<br>
      <b>Normal 19 %:</b> Ware vom Händler mit ausgewiesener Umsatzsteuer oder selbst importiert. Du zahlst Verkaufspreis × 19 ÷ 119 und ziehst die Vorsteuer aus der Rechnung ab.<br>
      <b>Beispiel:</b> Einkauf 20 €, Verkauf 30 € → normal ${eur(r2(30 * UST))}, Differenz ${eur(r2(10 * UST))}.</div>

    <h2>Einstellungen</h2>
    <div class="karte">
      <label>Besteuerung ab ${UST_AB}</label><select id="cModus"><option value="regel" ${an ? 'selected' : ''}>Mit Umsatzsteuer (Regelbesteuerung)</option><option value="klein" ${an ? '' : 'selected'}>Kleinunternehmer (keine Umsatzsteuer)</option></select>
      <label>Voranmeldung</label><select id="cTurnus"><option value="q" ${turnus() === 'q' ? 'selected' : ''}>vierteljährlich</option><option value="m" ${turnus() === 'm' ? 'selected' : ''}>monatlich</option></select>
      <label>Rücklage Einkommensteuer (% vom Gewinn)</label><input id="cEst" inputmode="decimal" value="${String(estSatz()).replace('.', ',')}">
      <label>Kartenbestand GK/GS: Woher kommt die Ware meistens?</label><select id="cKarten">${HERKUNFT_WAHL(ST.d['cfg:karten'])}</select>
      <div class="knopfleiste"><button class="knopf" id="cOk">Einstellungen speichern</button></div>
      <p class="leise klein">Die Einkommensteuer ist nur eine grobe Rücklage, sie hängt von deinem ganzen Einkommen im Jahr ab. Wie oft du die Voranmeldung abgibst, sagt dir das Finanzamt.</p>
    </div>
    <p class="leise klein">Rechenhilfe aus deinen Daten, keine Steuerberatung.</p>`;
  document.querySelectorAll('[data-tj]').forEach(b => b.onclick = () => { S.topfJahr = Number(b.dataset.tj); seiteTopf(); });
  const neu = async (e, m) => { const y = window.scrollY; if (await steuerSpeichern(e, m)) { seiteTopf(); window.scrollTo(0, y); } };
  const w = $('#tWeg'); if (w) w.onclick = () => neu({ ['weg:' + j]: r2(t.weg + t.offen) }, 'Als weggelegt gespeichert');
  const wa = $('#tWegAendern'); if (wa) wa.onclick = () => {
    const x = prompt('Wie viel hast du ' + j + ' insgesamt schon weggelegt? (€)', String(t.weg).replace('.', ','));
    if (x !== null) neu({ ['weg:' + j]: zahlEin(x) || '' }, 'Gespeichert');
  };
  document.querySelectorAll('[data-vst]').forEach(b => b.onclick = () => { const [id, a] = [b.dataset.vst.slice(0, b.dataset.vst.lastIndexOf('|')), b.dataset.vst.split('|').pop()]; neu({ ['V:' + id]: a }, 'Gespeichert'); });
  document.querySelectorAll('[data-eart]').forEach(s => s.onchange = () => { if (s.value) neu({ ['E:' + s.dataset.eart]: s.value }, 'Gespeichert'); });
  $('#cOk').onclick = () => {
    const est = zahlEin($('#cEst').value);
    if (est < 0 || est > 60) return toast('Bitte einen Satz zwischen 0 und 60 % eintragen.');
    neu({ 'cfg:modus': $('#cModus').value, 'cfg:turnus': $('#cTurnus').value, 'cfg:est': est, 'cfg:karten': $('#cKarten').value }, 'Einstellungen gespeichert');
  };
  aktionenVerbinden();
}

// ---------- Steuerart ändern (Einkauf / Ausgabe / Verkauf) ----------
function herkunftDialog(nr) {
  const e = S.d.E.find(x => x.nr === nr); if (!e) return;
  dialog(`<h2 style="margin-top:0">Woher ist die Ware?</h2><div class="klein"><b>${esc(e.positionen)}</b><br>${dt(e.datum)} · ${esc(e.haendler)} · ${eur(e.gesamt)}</div>
    <div class="auswahl" style="margin-top:10px">${Object.entries(HERKUNFT).map(([k, h]) => `<button data-h="${k}" class="${ST.d['E:' + nr] === k ? 'gewaehlt' : ''}"><b>${h.lang}</b><br><span class="klein leise">${h.info}</span></button>`).join('')}</div>
    <div class="knopfleiste"><button class="knopf zwei" onclick="dialogZu()">Schließen</button></div>`, box => {
    box.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { if (await steuerSpeichern({ ['E:' + nr]: b.dataset.h }, 'Steuerart gespeichert')) { dialogZu(); zeichnen(); } });
  });
}
async function vstUmschalten(nr) {
  if (await steuerSpeichern({ ['X:' + nr]: { r: 'a', a: 'n' }[ST.d['X:' + nr]] || 'r' }, 'Gespeichert')) zeichnen();
}
async function verkaufArtSetzen(id, art) { if (await steuerSpeichern({ ['V:' + id]: art }, 'Steuerart gespeichert')) { zeichnen(); verkaufDialog(id); } }
Object.assign(window, { herkunftDialog, vstUmschalten, verkaufArtSetzen });

// ---------- Einkäufe aus Mails: warten auf „geschäftlich / privat“ ----------
// P:<Schlüssel> = JSON {datum, haendler, shop, bestellnr, zahlungsart, typ:'ware'|'ausgabe', kategorie, positionen:[{produkt,menge,preisStueck}], versand, betrag, herkunft, frage}
function mailEinkaeufe() {
  return Object.entries(ST.d).filter(([k, w]) => k.startsWith('P:') && w.startsWith('{')).map(([k, w]) => { try { return Object.assign(JSON.parse(w), { key: k }); } catch (e) { return null; } })
    .filter(Boolean).sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
}
function mailKarten() {
  const L = mailEinkaeufe(); if (!L.length) return '';
  return `<h2>📧 Einkäufe aus deinen Mails <span class="chip gelb">${L.length}</span></h2>
    <p class="leise klein" style="margin-top:-6px">Unklar, ob geschäftlich. Tippe an, was es war. Privat wird nicht erfasst.</p>
    <div class="liste">${L.map(p => `<div class="eintrag" style="grid-template-columns:1fr auto"><div class="haupt" style="white-space:normal">${esc((p.positionen || []).map(x => (x.menge > 1 ? x.menge + '× ' : '') + x.produkt).join(', '))}</div><div class="rechts">${eur(Number(p.betrag))}</div>
      <div class="unter" style="grid-column:1/-1"><span>${dt(new Date(p.datum + 'T12:00:00'))}</span><span>${esc(p.haendler)}</span>${p.typ === 'ausgabe' ? `<span class="chip">Ausgabe: ${esc(p.kategorie || 'Sonstiges')}</span>` : `<span class="chip">Ware</span>${herkunftChip(p.herkunft)}`}${p.frage ? `<span>${esc(p.frage)}</span>` : ''}</div>
      <div class="knopfleiste" style="grid-column:1/-1;margin-top:6px">${p.typ === 'ausgabe' ? `<button class="knopf klein" data-mja="${esc(p.key)}">✓ Geschäftlich</button>` : `<button class="knopf klein" data-mja="${esc(p.key)}" data-mw="b">📦 Bestand</button><button class="knopf klein zwei" data-mja="${esc(p.key)}" data-mw="d">🚚 Direkt an Kunden</button>`}<button class="knopf klein zwei" data-mnein="${esc(p.key)}">🏠 Privat</button></div></div>`).join('')}</div>`;
}
function mailVerbinden() {
  document.querySelectorAll('[data-mnein]').forEach(b => b.onclick = async () => { if (await steuerSpeichern({ [b.dataset.mnein]: 'nein' }, 'Als privat gemerkt')) zeichnen(); });
  document.querySelectorAll('[data-mja]').forEach(b => b.onclick = async () => {
    const p = mailEinkaeufe().find(x => x.key === b.dataset.mja); if (!p) return;
    document.querySelectorAll('[data-mja], [data-mnein]').forEach(x => { x.disabled = true; });
    try { await mailUebernehmen(p, b.dataset.mw); toast('Erfasst'); await laden(); }
    catch (e) { toast('Fehler: ' + e.message); zeichnen(); }
  });
}
// Übernimmt einen Mail-Einkauf in Einkäufe bzw. Ausgaben (auch von der geplanten Aufgabe benutzt)
async function mailUebernehmen(p, wohin) {
  const n = { datum: p.datum, haendler: p.haendler || '', zahlungsart: p.zahlungsart || 'Sonstiges', beleg: null }, notiz = 'aus Mail' + (p.bestellnr ? ', Bestellnr. ' + p.bestellnr : '');
  if (p.bestellnr && S.d.E.some(e => String(e.bestellnr) === String(p.bestellnr) && e.status !== 'Storniert')) { await steuerSpeichern({ [p.key]: 'ja' }); throw new Error('Steht schon im Buch'); }
  const r = p.typ === 'ausgabe'
    ? await api('ausgabeNeu', Object.assign(n, { betrag: Number(p.betrag), kategorie: p.kategorie || 'Sonstiges', beschreibung: p.positionen.map(x => x.produkt).join(', ') + ' (' + notiz + ')' }))
    : await api('einkaufNeu', Object.assign(n, { shop: p.shop || '', bestellnr: p.bestellnr || '', versand: Number(p.versand) || 0, notiz,
      positionen: p.positionen.map(x => ({ produkt: x.produkt, kategorie: x.kategorie || 'TCG / Sammelkarten', menge: Number(x.menge) || 1, preisStueck: Number(x.preisStueck), suchbegriff: '' })) }));
  const nr = r.ergebnis && r.ergebnis.belegNr, e = { [p.key]: 'ja' };
  if (nr && wohin && p.typ !== 'ausgabe') e['W:' + nr] = wohin;
  if (nr && p.herkunft) e[(p.typ === 'ausgabe' ? 'X:' : 'E:') + nr] = p.herkunft;
  await steuerSpeichern(e);
  return nr;
}
