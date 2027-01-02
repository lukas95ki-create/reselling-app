/* Reselling-Buch – Rechnungen: fortlaufende Nummer für jeden Verkauf, PDF einzeln oder gesammelt, freie Rechnungen, Storno.
 * Speicher (Reiter „Steuer“):
 *   RL:<JJJJ-MM>-<n>  = [[Nummer, Bezug, Ausstellungsdatum], …]  Bezug: Verkaufs-ID | F (freie Rechnung) | S:<Nummer> (Storno)
 *   R:<Nummer>        = fertige Rechnung als JSON, festgeschrieben beim ersten Herunterladen (danach unveränderlich)
 *   RB:<Nummer>       = bezahlt am (nur freie Rechnungen) · RA:<Verkaufs-ID> = Name und Anschrift des Käufers
 *   RG:<Verkaufs-ID>  = ja: Verkauf vom eBay-Zweitkonto ist gewerblich · cfg:firma = eigene Angaben (JSON) · cfg:reauto = an
 * Nummern werden nie geändert oder gelöscht. Vor dem Vergeben immer frisch laden. Wird vor app.js geladen.
 */
'use strict';
const RE_AB = new Date(2027, 0, 1), RE_KLEIN = 250;   // bis 250 € genügt eine Kleinbetragsrechnung (§ 33 UStDV) ohne Käuferanschrift
const jsonVon = (t, sonst) => { try { return JSON.parse(t) || sonst; } catch (e) { return sonst; } };
const firma = () => jsonVon(ST.d['cfg:firma'], {});
const reAuto = () => ST.d['cfg:reauto'] === 'an';

let RE_CACHE = null;
function reDaten() {
  if (RE_CACHE && RE_CACHE.d === ST.d && !ST.lokal) return RE_CACHE;
  const L = [];
  Object.keys(ST.d).filter(k => k.startsWith('RL:')).forEach(k => jsonVon(ST.d[k], []).forEach(x => L.push({ nr: x[0], ref: x[1], datum: x[2] })));
  L.sort((a, b) => a.nr.localeCompare(b.nr, 'de', { numeric: true }));
  const storno = {}; L.forEach(x => { if (x.ref.startsWith('S:')) storno[x.ref.slice(2)] = x.nr; });
  const zuVerkauf = {}; L.forEach(x => { if (!storno[x.nr] && x.ref !== 'F' && !x.ref.startsWith('S:')) zuVerkauf[x.ref] = x; });
  RE_CACHE = { d: ST.d, L, storno, zuVerkauf };
  return RE_CACHE;
}
const reZuVerkauf = id => reDaten().zuVerkauf[id];

// Hängt neue Nummern an. extra(nr) liefert weitere Einträge, die im selben Schritt gespeichert werden.
let RE_LAEUFT = false;
async function reAnhaengen(refs, extra) {
  if (RE_LAEUFT) throw new Error('Rechnungsnummern werden gerade vergeben, bitte gleich noch einmal.');
  RE_LAEUFT = true;
  try {
    await steuerLaden();
    if (ST.lokal) throw new Error('Der Speicher in der Google-Tabelle ist nicht erreichbar.');
    const D = reDaten(), j = new Date().getFullYear(), pre = 'RE-' + j + '-';
    refs = refs.filter(r => r === 'F' || (r.startsWith('S:') ? !D.storno[r.slice(2)] : !D.zuVerkauf[r]));
    if (!refs.length) return [];
    let n = D.L.filter(x => x.nr.startsWith(pre)).reduce((m, x) => Math.max(m, Number(x.nr.slice(pre.length))), 0);
    const neu = refs.map(r => [pre + String(++n).padStart(4, '0'), r, iso()]), e = {};
    let t = 1, rest = neu.slice(); const mon = 'RL:' + iso().slice(0, 7) + '-';
    while (rest.length) {
      const da = jsonVon(ST.d[mon + t], []), platz = Math.max(0, 400 - da.length);   // Zellen bleiben klein
      if (platz) { e[mon + t] = JSON.stringify(da.concat(rest.slice(0, platz))); rest = rest.slice(platz); }
      t++;
    }
    if (extra) neu.forEach(x => Object.assign(e, extra(x[0])));
    if (!await steuerSpeichern(e)) throw new Error('Nummer wurde nicht gespeichert.');
    const ok = new Set(reDaten().L.map(x => x.nr + x.ref));
    if (!neu.every(x => ok.has(x[0] + x[1]))) throw new Error('Nummer wurde nicht gespeichert, bitte noch einmal.');
    return neu.map(x => x[0]);
  } finally { RE_LAEUFT = false; }
}
// Zweitkonto: erst fragen, ob gewerblich (Privatverkäufe bekommen keine Rechnung)
const reUnklar = v => v.plattform === 'eBay' && v.konto !== 'Haupt' && !S.d.privatGeprueft.has(v.id) && ST.d['RG:' + v.id] !== 'ja';
const reFaehig = v => aktiv(v) && !v.rechnung && v.status !== 'Unbezahlt' && umsatzVon(v) > 0;
const reOhneNummer = () => S.d.V.filter(v => reFaehig(v) && v.datum >= RE_AB && !reZuVerkauf(v.id)).sort((a, b) => a.datum - b.datum);
async function rechnungenVergeben() {
  if (!S.d || !reAuto() || ST.lokal || RE_LAEUFT) return;
  const L = reOhneNummer().filter(v => !reUnklar(v)); if (!L.length) return;
  try { await reAnhaengen(L.map(v => v.id)); if (S.seite === 'rechnungen') zeichnen(); } catch (e) { /* beim nächsten Laden wieder */ }
}

// ---------- Inhalt einer Rechnung ----------
function reDok(x) {
  const fest = ST.d['R:' + x.nr];
  if (fest) return Object.assign(jsonVon(fest, {}), { nr: x.nr, ref: x.ref, fest: true });
  const v = S.d.V.find(y => y.id === x.ref); if (!v) return null;
  // Genaue Karte bei „zum Aussuchen“-Angeboten aus der Masterliste ergänzen
  const karten = SAM.d ? S.d.Z.filter(z => z.verkaufId === v.id && z.menge > 0 && /^GK-/.test(z.artikelId)).map(z => { const p = SAM.d.ex.find(k => k.id === z.artikelId); return p ? (z.menge > 1 ? z.menge + '× ' : '') + [p.karte, p.set_code, p.nummer].filter(Boolean).join(' ') : ''; }).filter(Boolean) : [];
  const art = v.st ? v.st.art : 'klein', brutto = r2(umsatzVon(v)), b19 = art === '19' ? brutto : art === 'gemischt' ? v.st.b19 : 0, ust = r2(b19 * 19 / 119);
  return { nr: x.nr, ref: x.ref, datum: x.datum, leist: iso(v.datum), bestellnr: v.bestellnr, quelle: v.plattform, kunde: String(v.kaeufer || ''), adr: ST.d['RA:' + v.id] || '',
    pos: positionen(v).map(p => ({ m: p.menge, t: p.name })), karten: /aussuchen|auswahl/i.test(v.artikel) ? karten.join(', ') : '', ware: r2(v.vk), versand: r2(v.versand), erstattet: r2(v.erstattet),
    brutto, art, b19, netto: r2(b19 - ust), ust, bezahlt: true, firma: firma() };
}
function reFehlt(d) {
  if (!d) return ['Verkauf nicht gefunden'];
  if (d.fest) return [];
  const f = d.firma || {}, v = S.d.V.find(y => y.id === d.ref), L = [];
  if (!f.name || !f.strasse || !f.ort) L.push('Deine Angaben fehlen');
  else if (Math.abs(d.brutto) > RE_KLEIN && !f.stnr && !f.ustid) L.push('Deine Steuernummer fehlt');
  if (v && v.st && !v.st.klar) L.push('Steuerart unklar');
  if (Math.abs(d.brutto) > RE_KLEIN && !d.adr) L.push('Anschrift des Käufers fehlt (über 250 € Pflicht)');
  return L;
}
// Verkauf nach dem Festschreiben storniert oder erstattet?
function reVeraltet(d) { const v = d && d.fest && S.d.V.find(y => y.id === d.ref); return !!v && (!aktiv(v) || Math.abs(umsatzVon(v) - d.brutto) > 0.005); }
function reStatus(x, d) {
  const D = reDaten(), v = S.d.V.find(y => y.id === x.ref);
  if (x.ref.startsWith('S:')) return ['aus', 'Stornorechnung zu ' + x.ref.slice(2)];
  if (D.storno[x.nr]) return ['aus', 'storniert durch ' + D.storno[x.nr]];
  if (reVeraltet(d)) return ['krit', 'Verkauf geändert, bitte stornieren'];
  if (v && (!aktiv(v) || umsatzVon(v) <= 0)) return ['aus', v.privat ? 'Privatverkauf' : 'Verkauf ' + v.status.toLowerCase() + ', Rechnung gilt nicht'];
  if (x.ref === 'F') { const b = ST.d['RB:' + x.nr]; if (b) return ['gut', 'bezahlt am ' + dt(new Date(b + 'T12:00'))]; return d.faellig < iso() ? ['krit', 'überfällig seit ' + dt(new Date(d.faellig + 'T12:00'))] : ['warn', 'offen bis ' + dt(new Date(d.faellig + 'T12:00'))]; }
  const f = reFehlt(d); return f.length ? ['warn', f.join(' · ')] : ['gut', d.fest ? 'fertig, heruntergeladen' : 'fertig'];
}
const reLadbar = (x, d) => { const v = S.d.V.find(y => y.id === x.ref); return d && !reFehlt(d).length && (d.fest || !v || (aktiv(v) && umsatzVon(v) > 0)); };
const reUeberfaellig = () => reDaten().L.filter(x => x.ref === 'F' && !reDaten().storno[x.nr] && !ST.d['RB:' + x.nr] && (jsonVon(ST.d['R:' + x.nr], {}).faellig || '9') < iso());

// Bezahlte freie Rechnungen zählen wie ein Verkauf (Umsatz, Gewinn, Steuer). Wird in steuerAnwenden aufgerufen.
function reVerkaeufe() {
  const D = reDaten();
  return D.L.filter(x => x.ref === 'F' && !D.storno[x.nr] && ST.d['RB:' + x.nr] && ST.d['R:' + x.nr]).map(x => {
    const d = jsonVon(ST.d['R:' + x.nr], {}), am = ST.d['RB:' + x.nr], ek = Number(d.ek) || 0, porto = Number(d.porto) || 0;
    return { datum: new Date(am + 'T12:00:00'), plattform: 'Rechnung', konto: 'Direkt', bestellnr: x.nr, artikel: d.pos.map(p => (p.m > 1 ? p.m + 'x ' : '') + p.t).join(' + '), kaeufer: d.kunde, vk: d.brutto, versand: 0,
      gebuehren: 0, porto, erstattet: 0, ek, gewinn: r2(d.brutto - ek - porto), gewinnText: '', sendung: '', status: 'Bezahlt (Rechnung)', hinweis: '', monat: am.slice(0, 7), id: 'RE:' + x.nr, versender: '', artikelIds: '', ekQuelle: '', privat: false, rechnung: d.art };
  });
}

// ---------- PDF ----------
const skript = (src, da) => da() ? Promise.resolve() : new Promise((ok, err) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => err(new Error('PDF-Baustein nicht geladen, bist du offline?')); document.head.appendChild(s); });
const pdfText = s => String(s === null || s === undefined ? '' : s).normalize('NFC').replace(/[^\x20-\x7e\u00a0-\u00ff\u20ac\u2013\u2014\u2018-\u201e\u2022\u2026\n]/g, '').replace(/ {2,}/g, ' ').trim();
const pdfEur = n => eur(n).replace(/\u00a0/g, ' ').replace('\u2212', '-');
const ART_HINWEIS = {
  '25a': 'Gebrauchtgegenstände/Sonderregelung (Differenzbesteuerung nach § 25a UStG). Die Umsatzsteuer wird nicht gesondert ausgewiesen.',
  klein: 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.' };
function rePdfSeite(p, d) {
  const f = d.firma || {}, L = 20, R = 190, t = (s, x, y, o) => p.text(pdfText(s), x, y, o), datum = s => s ? new Date(s + 'T12:00').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  const schrift = (g, fett, farbe) => { p.setFont('helvetica', fett ? 'bold' : 'normal'); p.setFontSize(g); p.setTextColor(farbe || 30); };
  const storno = d.ref && d.ref.startsWith('S:');
  const fuss = () => { schrift(8, false, 110); p.setDrawColor(200); p.line(L, 277, R, 277);
    t([f.name, f.strasse, f.ort].filter(Boolean).join(' · '), L, 282); t([f.stnr ? 'Steuernummer: ' + f.stnr : '', f.ustid ? 'USt-IdNr.: ' + f.ustid : '', f.mail].filter(Boolean).join(' · '), L, 286); if (f.iban) t('IBAN: ' + f.iban, L, 290); };
  schrift(15, true); t(f.name, L, 24); schrift(9, false, 90); t([f.zusatz, f.strasse, f.ort].filter(Boolean).join(' · '), L, 30);
  schrift(7.5, false, 120); t([f.name, f.strasse, f.ort].filter(Boolean).join(', '), L, 50);
  schrift(10.5); const empf = d.adr ? pdfText(d.adr).split('\n') : ['Käufer: ' + d.kunde, d.quelle ? 'Kauf über ' + d.quelle : ''];
  empf.slice(0, 6).forEach((z, i) => t(z, L, 56 + i * 5));
  const meta = [[storno ? 'Stornorechnung' : 'Rechnung', d.nr], ['Rechnungsdatum', datum(d.datum)], [d.quelle && Math.abs(d.brutto) <= RE_KLEIN ? 'Kaufdatum' : 'Leistungsdatum', datum(d.leist)], d.bestellnr ? ['Bestellung', d.bestellnr] : null, d.faellig && !storno ? ['Zahlbar bis', datum(d.faellig)] : null].filter(Boolean);
  meta.forEach((m, i) => { schrift(9, false, 90); t(m[0], 125, 56 + i * 5.5); schrift(9.5, i === 0); t(m[1], R, 56 + i * 5.5, { align: 'right' }); });
  let y = 97; schrift(16, true); t(storno ? 'Stornorechnung' : 'Rechnung', L, y); y += 6;
  if (storno) { schrift(10); t('Storno der Rechnung ' + d.ref.slice(2) + ' vom ' + datum(d.vom), L, y); y += 6; }
  const kopf = () => { schrift(9, true); p.setFillColor(238, 241, 246); p.rect(L, y, R - L, 8, 'F'); t('Menge', L + 2, y + 5.4); t('Bezeichnung', L + 18, y + 5.4); t('Einzelpreis', 158, y + 5.4, { align: 'right' }); t('Betrag', R - 2, y + 5.4, { align: 'right' }); y += 13; };
  const platz = h => { if (y + h > 270) { fuss(); p.addPage(); y = 20; kopf(); } };
  kopf();
  const einzel = d.pos.length === 1 && d.ware !== undefined;
  d.pos.forEach(q => {
    schrift(10); const z = p.splitTextToSize(pdfText(q.t), 112); platz(z.length * 4.8 + 3);
    t(String(q.m), L + 2, y); z.forEach((s, i) => p.text(s, L + 18, y + i * 4.8));
    const preis = q.p !== undefined ? q.p : einzel ? d.ware / q.m : null;
    if (preis !== null) { t(pdfEur(r2(preis)), 158, y, { align: 'right' }); t(pdfEur(r2(preis * q.m)), R - 2, y, { align: 'right' }); }
    y += z.length * 4.8 + 2.5;
  });
  if (d.karten) { schrift(8.5, false, 90); const z = p.splitTextToSize('Gewählte Karten: ' + pdfText(d.karten), 112); platz(z.length * 4.2 + 3); z.forEach((s, i) => p.text(s, L + 18, y + i * 4.2)); y += z.length * 4.2 + 2; }
  platz(48); p.setDrawColor(200); p.line(L, y, R, y); y += 6;
  const s = (k, w, fett) => { schrift(fett ? 12 : 10, fett); t(k, 118, y); t(w, R - 2, y, { align: 'right' }); y += fett ? 8 : 5.6; };
  if (d.ware !== undefined && (d.versand || d.erstattet || !einzel)) s('Warenwert', pdfEur(d.ware));
  if (d.versand) s('Versand', pdfEur(d.versand));
  if (d.erstattet) s('Erstattung', pdfEur(-d.erstattet));
  if (d.b19) { if (d.art === 'gemischt') s('davon mit 19 % USt', pdfEur(d.b19)); s('Nettobetrag', pdfEur(d.netto)); s('zzgl. 19 % Umsatzsteuer', pdfEur(d.ust)); }
  y += 1.5; s('Gesamtbetrag', pdfEur(d.brutto), true);
  const H = [d.art === 'gemischt' ? 'Übrige Artikel: ' + ART_HINWEIS['25a'] : ART_HINWEIS[d.art], storno ? '' : d.bezahlt ? 'Der Betrag wurde bereits bezahlt.' : 'Bitte überweise den Betrag bis zum ' + datum(d.faellig) + ' unter Angabe der Rechnungsnummer.', d.text].filter(Boolean);
  schrift(9.5); H.forEach(h => { const z = p.splitTextToSize(pdfText(h), R - L); platz(z.length * 4.8 + 3); z.forEach(q => { p.text(q, L, y); y += 4.8; }); y += 2; });
  fuss();
}
async function rePdf(doks) {
  await skript('lib/jspdf.umd.min.js', () => window.jspdf);
  const p = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doks.forEach((d, i) => { if (i) p.addPage(); rePdfSeite(p, d); });
  return p;
}
function dateiSpeichern(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function reFestschreiben(doks) {
  const neu = doks.filter(d => !d.fest);
  for (let i = 0; i < neu.length; i += 40) {
    const e = {}; neu.slice(i, i + 40).forEach(d => { const k = Object.assign({}, d); delete k.fest; e['R:' + d.nr] = JSON.stringify(k); });
    if (!await steuerSpeichern(e)) throw new Error('Rechnungen konnten nicht gespeichert werden.');
  }
}
async function reLaden(nrs, form) {
  const E = reDaten().L.filter(x => nrs.includes(x.nr)).map(x => ({ x, d: reDok(x) })).filter(o => reLadbar(o.x, o.d)).map(o => o.d);
  if (!E.length) return toast('Noch keine Rechnung fertig. Schau, was fehlt.');
  try {
    document.body.style.cursor = 'progress'; if (E.length > 20) toast('Erstelle ' + E.length + ' Rechnungen …');
    await skript('lib/jspdf.umd.min.js', () => window.jspdf);
    await reFestschreiben(E);
    if (form === 'zip') {
      await skript('lib/fflate.js', () => window.fflate);
      const Z = {}; for (const d of E) Z[d.nr + '.pdf'] = new Uint8Array((await rePdf([d])).output('arraybuffer'));
      dateiSpeichern(new Blob([window.fflate.zipSync(Z, { level: 0 })], { type: 'application/zip' }), 'Rechnungen_' + E[0].nr + '_bis_' + E[E.length - 1].nr + '.zip');
    } else dateiSpeichern((await rePdf(E)).output('blob'), E.length === 1 ? E[0].nr + '.pdf' : 'Rechnungen_' + E[0].nr + '_bis_' + E[E.length - 1].nr + '.pdf');
    toast(E.length === 1 ? E[0].nr + ' heruntergeladen' : E.length + ' Rechnungen heruntergeladen');
    if (S.seite === 'rechnungen') zeichnen();
  } catch (e) { toast('Fehler: ' + e.message); }
  finally { document.body.style.cursor = ''; }
}

// ---------- Seite ----------
function seiteRechnungen() {
  const f = S.filter.re || (S.filter.re = { monat: '', zeig: '', suche: '', anzahl: 40 }), D = reDaten();
  const A = D.L.map(x => { const d = reDok(x); return { x, d, st: reStatus(x, d), ok: reLadbar(x, d) }; }).reverse();
  const leist = o => o.d ? String(o.d.leist || o.x.datum).slice(0, 7) : o.x.datum.slice(0, 7), monate = [...new Set(A.map(leist))].sort().reverse();
  const Z = { '': ['Alle', () => true], ok: ['✓ Fertig', o => o.ok], fehlt: ['⚠ Da fehlt was', o => o.st[0] === 'warn' && o.x.ref !== 'F' || o.st[0] === 'krit'], frei: ['✍️ Eigene', o => o.x.ref === 'F'], storno: ['Storniert', o => o.st[0] === 'aus'] };
  const M = A.filter(o => !f.monat || leist(o) === f.monat), s = f.suche.trim().toLowerCase();
  const L = M.filter(o => Z[f.zeig][1](o) && (!s || [o.x.nr, o.d && o.d.kunde, o.d && o.d.bestellnr, o.d && o.d.adr, o.d && o.d.pos.map(p => p.t).join(' ')].join(' ').toLowerCase().includes(s)));
  const bereit = L.filter(o => o.ok), fi = firma(), unklar = reOhneNummer().filter(reUnklar), alt = S.d.V.filter(v => reFaehig(v) && v.datum < RE_AB && !reZuVerkauf(v.id)).length;
  inhalt().innerHTML = `<h1>Rechnungen</h1>
    ${!fi.name || !fi.strasse || !fi.ort || !(fi.stnr || fi.ustid) ? `<div class="hinweis"><b>${fi.name ? 'Deine Steuernummer fehlt noch.' : 'Trag zuerst deine Angaben ein.'}</b> Sie stehen auf jeder Rechnung. <button class="chip" onclick="firmaDialog()">Jetzt eintragen ›</button></div>` : ''}
    ${!reAuto() ? `<div class="hinweis"><b>Automatik ist aus.</b> Eingeschaltet bekommt jeder Verkauf ab 01.01.2027 von selbst eine fortlaufende Nummer. <button class="chip" id="reAn">Einschalten</button></div>` : ''}
    <div class="aktionsleiste keindruck"><button class="knopf" id="reAlle" ${bereit.length ? '' : 'disabled'}>⬇ ${bereit.length} ${bereit.length === 1 ? 'Rechnung' : 'Rechnungen'} laden</button>
      <button class="knopf zwei" onclick="rechnungDialog()">＋ Eigene Rechnung</button><button class="knopf zwei" onclick="firmaDialog()">⚙️ Meine Angaben</button></div>
    <div class="kacheln mini" style="margin-top:14px">${[['', M.length, 'Rechnungen'], ['ok', M.filter(Z.ok[1]).length, 'fertig zum Laden'], ['fehlt', M.filter(Z.fehlt[1]).length, 'da fehlt was'], ['frei', eur(r2(M.filter(o => o.x.ref === 'F' && ['warn', 'krit'].includes(o.st[0])).reduce((a, o) => a + o.d.brutto, 0))), 'eigene, noch offen']]
      .map(k => `<button class="kachel klickbar ${k[0] === 'fehlt' && k[1] ? 'warnung' : ''}" data-rz="${k[0]}"><div class="wert">${k[1]}</div><div class="text">${k[2]} ›</div></button>`).join('')}</div>
    ${unklar.length ? `<div class="karte" style="margin-bottom:12px"><b>Zweitkonto: privat oder gewerblich?</b><div class="klein leise">Nur gewerbliche Verkäufe bekommen eine Rechnung.</div>
      ${unklar.slice(0, 8).map(v => `<div class="re-frage"><span>${esc(v.artikel)} · ${eur(umsatzVon(v))}</span><button class="chip" data-rg="${esc(v.id)}">Gewerblich, Rechnung erstellen</button></div>`).join('')}</div>` : ''}
    <div class="filter"><select id="reMonat" aria-label="Monat"><option value="">Alle Monate</option>${monate.map(m => `<option value="${m}" ${m === f.monat ? 'selected' : ''}>${monatName(m)}</option>`).join('')}</select>
      <input id="reSuche" type="search" placeholder="Nummer, Käufer, Artikel …" value="${esc(f.suche)}" aria-label="Rechnungen durchsuchen"></div>
    <div class="chipleiste">${Object.entries(Z).map(([k, z]) => { const n = M.filter(z[1]).length; return k && !n && f.zeig !== k ? '' : `<button data-rz="${k}" class="${f.zeig === k ? 'aktiv' : ''}">${z[0]}<span class="zahl">${n}</span></button>`; }).join('')}</div>
    ${L.slice(0, f.anzahl).map(o => `<div class="ek-zeile klickbar ${o.st[0] === 'aus' ? 'storno' : ''}" data-re="${esc(o.x.nr)}"><div class="ek-text">${o.d ? esc(o.d.pos.map(p => (p.m > 1 ? p.m + '× ' : '') + p.t).join(', ')) : 'Inhalt fehlt'}</div><b class="ek-preis">${o.d ? eur(o.d.brutto) : ''}</b>
      <div class="ek-unter"><span class="mono">${esc(o.x.nr)}</span><span>${o.d ? dt(new Date((o.d.leist || o.x.datum) + 'T12:00')) : ''}</span><span>${o.d ? esc(o.d.kunde) : ''}</span></div>
      <div class="ek-unter"><span><span class="punkt-st ${o.st[0]}" style="margin-left:0"></span>${esc(o.st[1])}</span></div></div>`).join('') || `<div class="leer">${D.L.length ? 'Keine Rechnung gefunden.' : 'Noch keine Rechnungen.'}</div>`}
    ${L.length > f.anzahl ? `<div class="knopfleiste" style="justify-content:center"><button class="knopf zwei" id="reMehr">Weitere ${L.length - f.anzahl} anzeigen</button></div>` : ''}
    ${alt && reAuto() ? `<details class="karte aufklapp"><summary>Auch für ältere Verkäufe?</summary><p class="klein">${alt} Verkäufe vor 2027 haben keine Rechnung. Sie bekämen neue Nummern mit dem heutigen Rechnungsdatum und dem alten Leistungsdatum, ohne Umsatzsteuer. Kläre vorher, welche davon privat waren.</p><button class="knopf zwei klein" id="reAlt">Nummern für alle ${alt} vergeben</button></details>` : ''}
    <p class="leise klein">Beim ersten Herunterladen wird eine Rechnung festgeschrieben und ändert sich danach nicht mehr. Fehler korrigierst du mit einer Stornorechnung. Hast du einem Käufer schon über eBay oder Cardmarket eine Rechnung geschickt, gib ihm diese nicht zusätzlich.</p>`;
  const neu = () => { const y = window.scrollY; seiteRechnungen(); window.scrollTo(0, y); };
  document.querySelectorAll('[data-rz]').forEach(b => b.onclick = () => { f.zeig = b.dataset.rz; f.anzahl = 40; neu(); });
  document.querySelectorAll('[data-re]').forEach(b => b.onclick = () => reDetail(b.dataset.re));
  document.querySelectorAll('[data-rg]').forEach(b => b.onclick = async () => { b.disabled = true; if (await steuerSpeichern({ ['RG:' + b.dataset.rg]: 'ja' })) { await rechnungenVergeben(); neu(); } });
  $('#reMonat').onchange = e => { f.monat = e.target.value; neu(); };
  let timer; $('#reSuche').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { f.suche = e.target.value; neu(); const i = $('#reSuche'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  const k = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  k('#reMehr', () => { f.anzahl += 80; neu(); });
  k('#reAn', async () => { if (await steuerSpeichern({ 'cfg:reauto': 'an' }, 'Automatik ist an')) { await rechnungenVergeben(); neu(); } });
  k('#reAlt', async () => { if (!confirm(alt + ' Rechnungsnummern für Verkäufe vor 2027 vergeben? Nummern lassen sich nicht wieder löschen.')) return;
    try { const n = await reAnhaengen(S.d.V.filter(v => reFaehig(v) && v.datum < RE_AB && !reUnklar(v) && !reZuVerkauf(v.id)).sort((a, b) => a.datum - b.datum).map(v => v.id)); toast(n.length + ' Nummern vergeben'); neu(); } catch (e) { toast('Fehler: ' + e.message); } });
  k('#reAlle', () => { const nrs = bereit.map(o => o.x.nr); if (nrs.length === 1) return reLaden(nrs);
    dialog(`<h2 style="margin-top:0">${nrs.length} Rechnungen laden</h2><p class="klein leise">Es wird geladen, was gerade gefiltert ist${f.monat ? ' (' + monatName(f.monat) + ')' : ''}. ${L.length - nrs.length ? L.length - nrs.length + ' sind noch nicht fertig oder storniert und werden ausgelassen.' : ''}</p>
      <div class="wohin-wahl"><button data-form="pdf"><span class="ic">📄</span><span><b>Eine PDF mit allen</b><span class="klein leise">Gut zum Ansehen und Drucken</span></span></button><button data-form="zip"><span class="ic">🗂️</span><span><b>ZIP mit einzelnen PDFs</b><span class="klein leise">Gut für Ablage und Steuerberater</span></span></button></div>
      <div class="knopfleiste"><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`, box => box.querySelectorAll('[data-form]').forEach(b => b.onclick = () => { dialogZu(); reLaden(nrs, b.dataset.form); })); });
}

// Stornorechnung zu einer festgeschriebenen Rechnung; gibt die neue Nummer zurück
async function reStornieren(nr) {
  const d = reDok(reDaten().L.find(y => y.nr === nr)), m = n => n === undefined ? undefined : -n || 0;
  const [sn] = await reAnhaengen(['S:' + nr], s => ({ ['R:' + s]: JSON.stringify(Object.assign({}, d, { nr: s, ref: 'S:' + nr, fest: undefined, datum: iso(), vom: d.datum, pos: d.pos.map(p => Object.assign({}, p, p.p !== undefined ? { p: -p.p } : {})),
    ware: m(d.ware), versand: m(d.versand), erstattet: m(d.erstattet), brutto: m(d.brutto), b19: m(d.b19), netto: m(d.netto), ust: m(d.ust), firma: firma() })) }));
  return sn;
}
function reDetail(nr) {
  const x = reDaten().L.find(y => y.nr === nr), d = x && reDok(x); if (!d) return toast('Rechnung nicht gefunden');
  const st = reStatus(x, d), v = S.d.V.find(y => y.id === x.ref), fehlt = reFehlt(d), storniert = reDaten().storno[nr], istS = x.ref.startsWith('S:'), z = (k, w) => `<tr><td>${k}</td><td style="white-space:normal">${w}</td></tr>`;
  dialog(`<h2 style="margin-top:0">${istS ? 'Stornorechnung' : 'Rechnung'} ${esc(nr)}</h2><div class="klein"><span class="punkt-st ${st[0]}" style="margin-left:0"></span>${esc(st[1])}</div>
    ${fehlt.length ? `<div class="hinweis klein">Vor dem Herunterladen: ${fehlt.map(esc).join(', ')}.</div>` : ''}
    <table style="margin-top:10px">${z('Käufer', esc(d.adr || d.kunde).replace(/\n/g, '<br>'))}${z('Rechnungsdatum', dt(new Date(d.datum + 'T12:00')))}${z(d.quelle && Math.abs(d.brutto) <= RE_KLEIN ? 'Kaufdatum' : 'Leistungsdatum', dt(new Date(d.leist + 'T12:00')))}
      ${d.bestellnr ? z('Bestellung', esc(d.quelle + ' ' + d.bestellnr)) : ''}${z('Artikel', esc(d.pos.map(p => p.m + '× ' + p.t).join(', ')) + (d.karten ? '<br><span class="leise klein">' + esc(d.karten) + '</span>' : ''))}
      ${d.b19 ? z('Netto', eur(d.netto)) + z('19 % Umsatzsteuer', eur(d.ust)) : ''}${z('Steuer', d.art === '25a' ? 'Differenzbesteuerung, keine Steuer ausgewiesen' : d.art === 'klein' ? 'ohne Umsatzsteuer (§ 19)' : d.art === 'gemischt' ? 'teils 19 %, teils Differenz' : 'normal 19 %')}
      <tr class="gesamt"><td>Gesamt</td><td>${eur(d.brutto)}</td></tr></table>
    <div class="knopfleiste">${reLadbar(x, d) ? '<button class="knopf" id="rdPdf">⬇ PDF laden</button>' : ''}
      ${!d.fest && v ? `<button class="knopf ${fehlt.some(t => /Anschrift/.test(t)) ? '' : 'zwei'}" id="rdAdr">Anschrift ${d.adr ? 'ändern' : 'eintragen'}</button>` : ''}
      ${fehlt.some(t => /^Deine/.test(t)) ? '<button class="knopf" onclick="firmaDialog()">Meine Angaben</button>' : ''}
      ${x.ref === 'F' && !storniert ? `<button class="knopf ${ST.d['RB:' + nr] ? 'zwei' : ''}" id="rdBez">${ST.d['RB:' + nr] ? 'Doch nicht bezahlt' : '✓ Bezahlt'}</button>` : ''}
      ${v && !v.rechnung ? `<button class="knopf zwei" onclick="verkaufDialog('${esc(v.id)}')">Zum Verkauf</button>` : ''}
      ${!istS && !storniert && d.fest ? '<button class="knopf zwei" id="rdSt">Stornieren</button>' : ''}<button class="knopf zwei" onclick="dialogZu()">Schließen</button></div>`, box => {
    const k = (id, fn) => { const b = $(id, box); if (b) b.onclick = fn; };
    k('#rdPdf', async () => { await reLaden([nr]); reDetail(nr); });
    k('#rdAdr', () => adresseDialog(v.id, nr));
    k('#rdBez', async () => {
      const da = ST.d['RB:' + nr], am = da ? '' : prompt('Bezahlt am (TT.MM.JJJJ)?', new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })); if (am === null) return;
      const m = am && am.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/); if (!da && !m) return toast('Bitte ein Datum wie 05.01.2027 eintragen.');
      if (await steuerSpeichern({ ['RB:' + nr]: da ? '' : m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') }, da ? 'Wieder offen' : 'Als bezahlt gespeichert')) { dialogZu(); zeichnen(); } });
    k('#rdSt', async () => {
      if (!confirm('Rechnung ' + nr + ' stornieren? Es entsteht eine Stornorechnung mit eigener Nummer.' + (v && aktiv(v) ? ' Der Verkauf bekommt danach eine neue Rechnung.' : ''))) return;
      try {
        const sn = await reStornieren(nr);
        toast('Storniert: ' + sn); await rechnungenVergeben(); dialogZu(); zeichnen(); reDetail(sn);
      } catch (e) { toast('Fehler: ' + e.message); } });
  });
}
function adresseDialog(id, nr) {
  const v = S.d.V.find(y => y.id === id);
  dialog(`<h2 style="margin-top:0">Anschrift des Käufers</h2><p class="klein leise">${esc(v.kaeufer)}. Name und Anschrift stehen in der Bestellung. <a href="${bestellLink(v)}" target="_blank" rel="noopener">Bestellung öffnen</a></p>
    <label>Name und Anschrift</label><textarea id="adT" rows="4" placeholder="Max Muster&#10;Straße 1&#10;12345 Ort">${esc(ST.d['RA:' + id] || '')}</textarea>
    <div class="knopfleiste"><button class="knopf" id="adOk">Speichern</button><button class="knopf zwei" onclick="reDetail('${esc(nr)}')">Zurück</button></div>`, box => {
    $('#adOk', box).onclick = async () => { if (await steuerSpeichern({ ['RA:' + id]: $('#adT', box).value.trim() }, 'Anschrift gespeichert')) { zeichnen(); reDetail(nr); } };
  });
}
function firmaDialog() {
  const f = firma(), i = (k, l, p) => `<label>${l}</label><input data-f="${k}" value="${esc(f[k] || '')}" placeholder="${p || ''}">`;
  dialog(`<h2 style="margin-top:0">Meine Angaben</h2><p class="klein leise">Stehen auf jeder neuen Rechnung. Schon heruntergeladene Rechnungen ändern sich nicht.</p>
    ${i('name', 'Vor- und Nachname')}${i('zusatz', 'Geschäftsbezeichnung (optional)', 'z. B. flagship95')}${i('strasse', 'Straße und Hausnummer')}${i('ort', 'PLZ und Ort')}
    ${i('stnr', 'Steuernummer', 'steht auf Briefen vom Finanzamt')}${i('ustid', 'USt-IdNr. (falls vorhanden)', 'DE…')}${i('mail', 'E-Mail (optional)')}${i('iban', 'IBAN für eigene Rechnungen (optional)')}
    <div class="knopfleiste"><button class="knopf" id="fiOk">Speichern</button><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`, box => {
    $('#fiOk', box).onclick = async () => {
      const n = {}; box.querySelectorAll('[data-f]').forEach(x => { if (x.value.trim()) n[x.dataset.f] = x.value.trim(); });
      if (!n.name || !n.strasse || !n.ort) return toast('Name, Straße und Ort brauchst du mindestens.');
      if (await steuerSpeichern({ 'cfg:firma': JSON.stringify(n) }, 'Gespeichert')) { dialogZu(); zeichnen(); }
    };
  });
}

// ---------- Eigene Rechnung (ohne eBay/Cardmarket) ----------
function rechnungDialog() {
  const kunden = {}; reDaten().L.filter(x => x.ref === 'F').forEach(x => { const d = jsonVon(ST.d['R:' + x.nr], {}); if (d.kunde) kunden[d.kunde] = d.adr; });
  const zeile = () => `<div class="position re-pos"><label>Bezeichnung</label><input class="rT" placeholder="z. B. Glurak ex OBF 125"><div class="reihe"><div><label>Menge</label><input class="rM" type="number" min="1" value="1"></div><div><label>Preis/Stück € (brutto)</label><input class="rP" inputmode="decimal" placeholder="0,00"></div></div></div>`;
  dialog(`<h2 style="margin-top:0">Eigene Rechnung</h2><p class="klein leise">Für Verkäufe außerhalb von eBay und Cardmarket. Die bekommen ihre Rechnung von selbst.</p>
    <label>Kunde</label><input id="rKunde" list="rKunden" autocomplete="off"><datalist id="rKunden">${Object.keys(kunden).map(k => `<option value="${esc(k)}">`).join('')}</datalist>
    <label>Straße, PLZ und Ort</label><textarea id="rAdr" rows="2"></textarea>
    <div id="rPos">${zeile()}</div><button class="link-knopf" id="rPlus">＋ weitere Position</button>
    <label>Steuer</label><select id="rArt">${regel() ? '<option value="">– bitte wählen –</option><option value="19">Normal, 19 % Umsatzsteuer</option><option value="25a">Differenzbesteuerung (Ware von privat gekauft)</option>' : '<option value="klein">Ohne Umsatzsteuer (§ 19)</option>'}</select>
    <div class="reihe"><div><label>Einkaufspreis gesamt €</label><input id="rEk" inputmode="decimal" placeholder="0,00"></div><div><label>Porto €</label><input id="rPorto" inputmode="decimal" placeholder="0,00"></div></div>
    <p class="klein leise" style="margin:4px 0 0">Nur für deinen Gewinn, steht nicht auf der Rechnung.</p>
    <div class="reihe"><div><label>Leistungsdatum</label><input id="rLeist" type="date" value="${iso()}"></div><div><label>Zahlbar in Tagen</label><input id="rZiel" type="number" min="0" value="14"></div></div>
    <label>Text auf der Rechnung (optional)</label><input id="rText">
    <div class="summe"><span>Gesamt</span><span id="rSumme">0,00 €</span></div>
    <div class="knopfleiste"><button class="knopf" id="rOk">Rechnung erstellen</button><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`, box => {
    $('#dialog').onclick = null;
    const pos = () => [...box.querySelectorAll('.re-pos')].map(p => ({ t: $('.rT', p).value.trim(), m: Number($('.rM', p).value) || 1, p: zahlEin($('.rP', p).value) })).filter(p => p.t), summe = () => r2(pos().reduce((s, p) => s + p.m * p.p, 0));
    box.oninput = e => { $('#rSumme', box).textContent = eur(summe()); if (e.target.id === 'rKunde' && kunden[e.target.value] && !$('#rAdr', box).value) $('#rAdr', box).value = kunden[e.target.value].split('\n').slice(1).join('\n'); };
    $('#rPlus', box).onclick = () => $('#rPos', box).insertAdjacentHTML('beforeend', zeile());
    $('#rOk', box).onclick = async () => {
      const f = firma(), P = pos(), art = $('#rArt', box).value, kunde = $('#rKunde', box).value.trim(), adr = $('#rAdr', box).value.trim(), leist = $('#rLeist', box).value, brutto = summe(), ek = zahlEin($('#rEk', box).value);
      if (!f.name || !f.strasse || !f.ort || !(f.stnr || f.ustid)) return toast('Zuerst „Meine Angaben“ mit Steuernummer ausfüllen.');
      if (!kunde || !adr) return toast('Bitte Kunde und Anschrift eintragen.');
      if (!P.length || P.some(p => !p.p)) return toast('Bitte jede Position mit Preis eintragen.');
      if (!art) return toast('Bitte die Steuer auswählen.');
      if (art === '25a' && !ek) return toast('Für die Differenzbesteuerung brauchst du den Einkaufspreis.');
      if (!leist) return toast('Bitte das Leistungsdatum eintragen.');
      if (!confirm('Rechnung über ' + eur(brutto) + ' an ' + kunde + ' erstellen? Danach lässt sie sich nur noch stornieren.')) return;
      const b = $('#rOk', box); b.disabled = true;
      try {
        const faellig = new Date(); faellig.setDate(faellig.getDate() + (Number($('#rZiel', box).value) || 0));
        const ust = art === '19' ? r2(brutto * 19 / 119) : 0;
        const [nr] = await reAnhaengen(['F'], n => ({ ['R:' + n]: JSON.stringify({ nr: n, ref: 'F', datum: iso(), leist, faellig: iso(faellig), kunde, adr: kunde + '\n' + adr, pos: P, brutto, art, b19: art === '19' ? brutto : 0, netto: art === '19' ? r2(brutto - ust) : 0, ust, ek, porto: zahlEin($('#rPorto', box).value), text: $('#rText', box).value.trim(), firma: f }) }));
        toast('Erstellt: ' + nr); zeichnen(); reDetail(nr);
      } catch (e) { toast('Fehler: ' + e.message); b.disabled = false; }
    };
  });
}
Object.assign(window, { reDetail, firmaDialog, rechnungDialog, reLaden });
