/* Reselling-Buch – Zahlen zum Antippen: jede Kennzahl zeigt, woraus sie besteht. Dazu der Verlauf für die Zurück-Taste.
 * postenDialog(titel, summe, zeilen, kopf): zeilen = [{t: Titel, u: Untertitel, b: Betrag/Text, s: Sortierwert, d: Datum, k: Funktion}]
 * Wird vor app.js geladen.
 */
'use strict';
function postenDialog(titel, summe, zeilen, kopf) {
  let sort = 's', suche = '', n = 60;
  const auf = () => dialog(`<h2 style="margin:0">${titel}</h2><div class="po-summe">${summe}</div>${kopf || ''}
    ${zeilen.length > 5 ? `<div class="filter" style="margin:12px 0 8px"><input id="poS" type="search" placeholder="Suchen …" value="${esc(suche)}" aria-label="Liste durchsuchen"><div class="segment"><button data-po="s">Größte</button><button data-po="d">Neueste</button></div></div>` : ''}
    <div class="po-liste" id="poL"></div><div class="knopfleiste po-fuss"><button class="knopf zwei" onclick="dialogZu()">Schließen</button></div>`, box => {
    const malen = () => {
      const q = suche.toLowerCase(), L = zeilen.filter(z => !q || (z.t + ' ' + (z.u || '')).toLowerCase().includes(q)).sort(sort === 's' ? (a, b) => Math.abs(b.s || 0) - Math.abs(a.s || 0) : (a, b) => (b.d || 0) - (a.d || 0));
      box.querySelectorAll('[data-po]').forEach(b => b.classList.toggle('aktiv', b.dataset.po === sort));
      $('#poL', box).innerHTML = L.slice(0, n).map(z => `<button data-i="${zeilen.indexOf(z)}" ${z.k ? '' : 'disabled'}><span class="po-t"><span>${esc(z.t)}</span><span class="klein leise">${esc(z.u || '')}</span></span><b>${z.b}</b></button>`).join('')
        + (L.length > n ? `<button class="po-mehr" id="poM">Weitere ${L.length - n} anzeigen</button>` : '') || '<div class="leer">Nichts gefunden.</div>';
      box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const y = box.scrollTop; zeilen[Number(b.dataset.i)].k(); zurueckKnopf(() => { auf(); $('#dialogBox').scrollTop = y; }); });
      const m = $('#poM', box); if (m) m.onclick = () => { n += 100; malen(); };
    };
    box.querySelectorAll('[data-po]').forEach(b => b.onclick = () => { sort = b.dataset.po; malen(); });
    const s = $('#poS', box); if (s) s.oninput = () => { suche = s.value; malen(); };
    malen(); box.scrollTop = 0;
  });
  auf();
}
function zurueckKnopf(fn) {
  const box = $('#dialogBox'); if ($('#dialog').hidden) return;
  box.insertAdjacentHTML('afterbegin', '<button class="link-knopf po-zurueck">‹ Zurück zur Liste</button>'); $('.po-zurueck', box).onclick = fn;
}
const postenVerkauf = (v, wert, text) => ({ t: v.artikel, u: dt(v.datum) + ' · ' + kontoLabel(v) + ' · ' + v.kaeufer, b: text !== undefined ? text : eur(r2(wert)), s: wert, d: v.datum, k: () => verkaufDialog(v.id) });
const postenEinkauf = (e, wert) => ({ t: e.positionen, u: dt(e.datum) + ' · ' + e.haendler, b: eur(r2(wert === undefined ? e.gesamt : wert)), s: wert === undefined ? e.gesamt : wert, d: e.datum, k: () => einkaufDetail(e.nr) });
const postenAusgabe = (a, wert) => ({ t: a.beschreibung || a.kategorie, u: dt(a.datum) + ' · ' + a.kategorie, b: eur(r2(wert === undefined ? a.betrag : wert)), s: wert === undefined ? a.betrag : wert, d: a.datum, k: null });

// Verteilung nach Konto als Balken
function kontoVerteilung(V, wert) {
  const K = {}; V.forEach(v => { const k = kontoName(v); K[k] = (K[k] || 0) + wert(v); });
  const E = Object.entries(K).filter(x => Math.abs(x[1]) > 0.004).sort((a, b) => b[1] - a[1]), max = Math.max(...E.map(x => Math.abs(x[1])), 0.01), farbe = kontoFarben();
  return E.length > 1 ? `<div class="hbalken po-konto">${E.map(([k, w]) => `<div class="hb-zeile"><div class="hb-name"><span class="punkt" style="background:${farbe[k]}"></span>${esc(kontoLabelName(k))}</div><div class="hb-wert">${eur(r2(w))}</div><div class="hb-bahn"><div style="width:${Math.abs(w) / max * 100}%;background:${farbe[k]}"></div></div></div>`).join('')}</div>` : '';
}
// Kennzahl einer Verkaufsliste aufschlüsseln
function kennzahl(was, V, zeitraum) {
  const A = V.filter(aktiv), fertig = A.filter(v => v.gewinn !== null), Z = vkZahlen(A), T = n => n + ' · ' + zeitraum, su = (L, fn) => r2(L.reduce((s, v) => s + (fn(v) || 0), 0));
  const einfach = (name, fn, text) => { const L = A.filter(v => Math.abs(fn(v) || 0) > 0.004); return postenDialog(T(name), eur(su(A, fn)), L.map(v => postenVerkauf(v, fn(v) || 0)), (text || '') + kontoVerteilung(L, v => fn(v) || 0)); };
  const offenHinweis = Z.offen ? `<p class="klein"><button class="chip gelb" onclick="dialogZu();filterSetzen('ekfehlt')">${Z.offen} ${Z.offen === 1 ? 'Verkauf ist' : 'Verkäufe sind'} noch offen ›</button> Dort fehlt Einkaufspreis oder Porto.</p>` : '';
  const zeile = (k, w, kl) => `<tr class="${kl || ''}"><td>${k}</td><td>${eur(w)}</td></tr>`;
  const rechnung = () => `<table class="po-rechnung">${zeile(Z.offen ? 'Umsatz (ohne offene)' : 'Umsatz', su(fertig, umsatzVon))}${zeile('− Gebühren', su(fertig, v => v.gebuehren))}${zeile('− Porto', su(fertig, v => v.porto))}${zeile('− Einkaufspreis', su(fertig, v => v.ek))}
    ${fertig.some(v => v.st) ? zeile('− Umsatzsteuer', su(fertig, v => v.st && v.st.ust)) + zeile('+ Vorsteuer', su(fertig, v => v.st && v.st.vstGeb + v.st.vstEk)) : ''}${zeile('Gewinn', Z.gewinn, 'gesamt')}</table>${offenHinweis}`;
  const proz = v => umsatzVon(v) ? Math.round(v.gewinn / umsatzVon(v) * 100) : 0;
  ({ n: () => postenDialog(T('Verkäufe'), String(A.length), A.map(v => postenVerkauf(v, umsatzVon(v))), kontoVerteilung(A, umsatzVon)),
    umsatz: () => einfach('Umsatz', umsatzVon),
    gebuehren: () => einfach('Gebühren', v => v.gebuehren, `<p class="klein leise">${Z.umsatz ? (Z.gebuehren / Z.umsatz * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 }) : 0} % vom Umsatz</p>`),
    porto: () => einfach('Porto', v => v.porto),
    ust: () => einfach('Umsatzsteuer', v => v.st && v.st.ust),
    gewinn: () => postenDialog(T('Gewinn'), eur(Z.gewinn), fertig.map(v => postenVerkauf(v, v.gewinn, `<span class="${v.gewinn >= 0 ? 'plus' : 'minus'}">${v.gewinn >= 0 ? '+' : ''}${eur(v.gewinn)}</span>`)), rechnung()),
    schnitt: () => postenDialog(T('Ø Gewinn'), Z.schnitt === null ? '–' : eur(Z.schnitt), fertig.map(v => postenVerkauf(v, v.gewinn)), `<p class="klein leise">${eur(Z.gewinn)} Gewinn ÷ ${fertig.length} Verkäufe</p>${offenHinweis}`),
    marge: () => postenDialog(T('Marge'), Z.marge === null ? '–' : Z.marge + ' %', fertig.map(v => postenVerkauf(v, proz(v), proz(v) + ' %')), `<p class="klein leise">${eur(Z.gewinn)} Gewinn ÷ ${eur(su(fertig, umsatzVon))} Umsatz</p>${offenHinweis}`),
    offen: () => postenDialog(T('Noch offen'), String(Z.offen), A.filter(v => v.gewinn === null).map(v => postenVerkauf(v, umsatzVon(v), v.ek === null ? 'EK fehlt' : 'Porto fehlt'))) })[was]();
}
const kzVerbinden = (V, zeitraum) => document.querySelectorAll('main [data-kz]').forEach(b => { tastbar(b); b.onclick = () => kennzahl(b.dataset.kz, V, zeitraum); });
// Anklickbare Elemente auch per Tastatur
const tastbar = el => { if (el.tagName === 'BUTTON') return; el.tabIndex = 0; el.setAttribute('role', 'button'); el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } }; };

// EÜR und Steuer-Topf: Zeile → Liste
function euerPosten(was, j) {
  const imJ = x => x.datum && x.datum.getFullYear() === j, V = S.d.V.filter(v => aktiv(v) && imJ(v)), z = String(j);
  if (was === 'einnahmen') return kennzahl('umsatz', V, z);
  if (was === 'gebuehren' || was === 'porto' || was === 'gewinn') return kennzahl(was, V, z);
  if (was === 'ware') { const L = S.d.E.filter(e => gueltig(e) && imJ(e)); return postenDialog('Wareneinkauf · ' + z, eur(r2(L.reduce((s, e) => s + e.gesamt, 0))), L.map(e => postenEinkauf(e))); }
  const L = S.d.A.filter(a => gueltig(a) && imJ(a) && (was === '*' || a.kategorie === was));
  postenDialog((was === '*' ? 'Ausgaben' : esc(was)) + ' · ' + z, eur(r2(L.reduce((s, a) => s + a.betrag, 0))), L.map(a => postenAusgabe(a)));
}
function topfPosten(was, j) {
  const V = S.d.V.filter(v => v.st && steuerDatum(v).getFullYear() === j), z = ' · ' + j, su = L => eur(r2(L.reduce((s, x) => s + x.s, 0)));
  const zeig = (n, L, k) => postenDialog(n + z, su(L), L, k);
  if (was === 'ust19') return zeig('Umsatzsteuer 19 %', V.filter(v => v.st.art !== '25a').map(v => postenVerkauf(v, v.st.ust)), '<p class="klein leise">Verkaufspreis × 19 ÷ 119</p>');
  if (was === 'ust25') return zeig('Umsatzsteuer Differenz', V.filter(v => v.st.art === '25a').map(v => postenVerkauf(v, v.st.ust)), '<p class="klein leise">(Verkauf − Einkauf) × 19 ÷ 119</p>');
  if (was === 'vstGeb') return zeig('Vorsteuer Gebühren', V.filter(v => v.st.vstGeb).map(v => postenVerkauf(v, v.st.vstGeb)));
  if (was === 'vstWare') return zeig('Vorsteuer Ware', S.d.E.filter(e => e.datum && e.datum.getFullYear() === j && vstEinkauf(e)).map(e => postenEinkauf(e, vstEinkauf(e))));
  zeig('Vorsteuer Ausgaben', S.d.A.filter(a => a.datum && a.datum.getFullYear() === j && vstAusgabe(a)).map(a => postenAusgabe(a, vstAusgabe(a))));
}
function einkaufPosten(was) {
  const m = iso().slice(0, 7), j = m.slice(0, 4), L = S.d.E.filter(e => gueltig(e) && e.datum && iso(e.datum).startsWith(was === 'monat' ? m : j));
  postenDialog('Einkauf · ' + (was === 'monat' ? monatName(m) : j), eur(r2(L.reduce((s, e) => s + e.gesamt, 0))), L.map(e => postenEinkauf(e)));
}

// ---------- Zurück-Taste (Handy und Browser) ----------
// Jeder Seitenwechsel und jede Ebene im Bestand wird gemerkt. Ist ein Fenster offen, schließt Zurück zuerst das Fenster.
const VERLAUF = { still: false };
const verlaufStand = () => ({ seite: S.seite, inv: S.filter.inv ? Object.assign({}, S.filter.inv) : null, bereich: S.filter.bereich || '', y: window.scrollY });
function verlaufMerken() { if (!VERLAUF.still) { const y = Object.assign({}, history.state || {}, { y: window.scrollY }); history.replaceState(y, ''); history.pushState(Object.assign(verlaufStand(), { y: 0 }), ''); } }
window.addEventListener('popstate', e => {
  if (!S.d) return;
  if (!$('#dialog').hidden) { dialogZu(); history.pushState(verlaufStand(), ''); return; }
  const z = e.state || { seite: 'start' };
  VERLAUF.still = true; S.seite = z.seite || 'start'; if (z.inv) { S.filter.inv = Object.assign({}, z.inv); invFilterSpeichern(); } if (z.bereich) S.filter.bereich = z.bereich;
  S.gezeigt = null; zeichnen(); window.scrollTo(0, z.y || 0); VERLAUF.still = false;
});
Object.assign(window, { kennzahl, euerPosten, topfPosten, einkaufPosten, postenDialog });
