/* Reselling-Buch – Einkaufsseite als Dashboard, Kennzeichnung „Wohin ging die Ware?“, Startseite, Menü „Mehr“.
 * Speicher (Reiter „Steuer“): W:<Beleg-Nr> = b (Bestand) | d (direkt an den Kunden / Dropshipping) | p (privat).
 * Ohne Eintrag: Produktname enthält „Direktversand“ → d, sonst b.
 * d: Ware zählt als Betriebsausgabe, aber nicht zum Bestand; sie wird einem Verkauf zugeordnet.
 * p: zählt weder als Betriebsausgabe noch zum Bestand. Wird vor app.js geladen.
 */
'use strict';
const WOHIN = {
  b: { ic: '📦', kurz: 'Bestand', lang: 'In den Bestand', info: 'Kommt zu dir und liegt auf Lager' },
  d: { ic: '🚚', kurz: 'Direkt an Kunden', lang: 'Direkt an den Kunden (Dropshipping)', info: 'Kommt nie ins Lager, gehört zu einem Verkauf' },
  p: { ic: '🏠', kurz: 'Privat', lang: 'Privat', info: 'Zählt nicht fürs Geschäft und nicht zum Bestand' }
};
const PRIVAT_NOTIZ = 'privater Einkauf';
const artikelZu = nr => S.d.B.filter(b => b.nr === nr);
const wohinNr = (nr, text) => WOHIN[ST.d['W:' + nr]] ? ST.d['W:' + nr] : /Direktversand/i.test(text || '') ? 'd' : 'b';
const wohinVon = e => wohinNr(e.nr, e.positionen);
// Zählt dieser Artikel zum Lager? (direkt an Kunden und privat: nein)
const lagerArtikel = b => wohinNr(b.nr, b.produkt) === 'b';
// Erst ab 2027 nachfragen, ältere Einkäufe gelten als Bestand
const einordnenOffen = e => e.status !== 'Storniert' && e.quelle !== 'Übernahme' && e.datum && e.datum.getFullYear() >= UST_AB && !ST.d['W:' + e.nr] && !/Direktversand/i.test(e.positionen);
const artOffen = e => gueltig(e) && e.quelle !== 'Übernahme' && !ST.d['E:' + e.nr] && regel();
// Direkt-Ware, die noch an keinem Verkauf hängt
const direktOffen = () => S.d.B.filter(b => b.rest > 0 && !['Storniert', 'Privat', 'Verkauft'].includes(b.status) && wohinNr(b.nr, b.produkt) === 'd');
const portoFehlt = v => aktiv(v) && v.status !== 'Unbezahlt' && v.datum >= S.d.buchAb && v.ek !== null && v.porto === null;

// ---------- Was ist zu tun? (Startseite + Einkauf) ----------
function zuTun(nurEinkauf) {
  const erl = erledigtListe();
  const ek = [
    ['📧', mailEinkaeufe().length, 'Einkäufe aus Mails prüfen', 'Geschäftlich, direkt an Kunden oder privat?', "einkaufZeigen('mail')"],
    ['🧭', S.d.E.filter(einordnenOffen).length, 'Einkäufe einordnen', 'Bestand, direkt an Kunden oder privat?', "einkaufZeigen('offen')"],
    ['🚚', direktOffen().length, 'Direkt-Ware ohne Verkauf', 'Dem passenden Verkauf zuordnen', "einkaufZeigen('direktoffen')"],
    ['🏦', S.d.E.filter(artOffen).length, 'Einkäufe ohne Steuerart', 'Woher kommt die Ware?', "einkaufZeigen('steuer')"]];
  const L = nurEinkauf ? ek : [
    ['📮', zuVersenden().filter(v => !erl[v.id]).length, 'Pakete verschicken', 'Packen, Etikett, abhaken', "geheZu('versand')"],
    ['↩️', S.d.V.filter(wareOffen).length, 'Erstattet: Ware zurück?', 'Dann geht sie wieder in den Bestand', "wareOffenListe()"],
    ['📄', reUeberfaellig().length, 'Rechnungen überfällig', 'Noch kein Geld eingegangen', "S.filter.re={monat:'',zeig:'frei',suche:'',anzahl:40};geheZu('rechnungen')"],
    ...ek,
    ['🧾', ohneEk().length, 'Verkäufe ohne Einkaufspreis', 'Sonst fehlt der Gewinn', "filterSetzen('ekfehlt')"],
    ['✉️', S.d.V.filter(portoFehlt).length, 'Verkäufe ohne Porto', 'Was hat der Versand gekostet?', "filterSetzen('portofehlt')"]];
  return L.filter(x => x[1]);
}
function zuTunHtml(L, leer) {
  return L.length ? `<div class="tun">${L.map(x => `<button onclick="${x[4]}"><span class="ic">${x[0]}</span><span><b>${x[2]}</b><span class="klein leise">${x[3]}</span></span><span class="tun-zahl">${x[1]}</span></button>`).join('')}</div>`
    : `<div class="karte tun-leer">✓ ${leer}</div>`;
}
function einkaufZeigen(was) {
  S.filter.e = { zeig: was === 'mail' ? '' : was, suche: '', anzahl: 20 };
  geheZu('einkauf');
  const ziel = $(was === 'mail' ? '#eMails' : '#eListe'); if (ziel) ziel.scrollIntoView({ block: 'start' });
}

// ---------- Seite: Einkauf ----------
const E_FILTER = {
  '': ['Alle', () => true], b: ['📦 Bestand', e => wohinVon(e) === 'b'], d: ['🚚 Direkt', e => wohinVon(e) === 'd'], p: ['🏠 Privat', e => wohinVon(e) === 'p'],
  offen: ['🧭 Einordnen', einordnenOffen], direktoffen: ['🚚 Ohne Verkauf', e => direktOffen().some(b => b.nr === e.nr)], steuer: ['🏦 Steuerart fehlt', artOffen] };

function seiteEinkauf() {
  const f = S.filter.e || (S.filter.e = { zeig: '', suche: '', anzahl: 20 });
  const E = S.d.E.slice().sort((a, b) => b.datum - a.datum || String(b.nr).localeCompare(String(a.nr), 'de', { numeric: true }));
  const j = new Date().getFullYear(), monat = iso().slice(0, 7), zaehlt = E.filter(e => gueltig(e) && e.datum);
  const summe = L => eur(r2(L.reduce((s, e) => s + e.gesamt, 0)));
  const imM = zaehlt.filter(e => iso(e.datum).slice(0, 7) === monat), imJ = zaehlt.filter(e => e.datum.getFullYear() === j), direkt = imJ.filter(e => wohinVon(e) === 'd');
  const lager = imBestand();
  if (!E_FILTER[f.zeig]) f.zeig = '';
  const s = f.suche.trim().toLowerCase();
  const L = E.filter(e => E_FILTER[f.zeig][1](e) && (!s || [e.nr, e.haendler, e.shop, e.bestellnr, e.positionen].join(' ').toLowerCase().includes(s)));
  const kachel = (ic, w, t, klick) => `<div class="kachel ${klick ? 'klickbar' : ''}" ${klick ? `onclick="${klick}"` : ''}><div class="ic">${ic}</div><div class="wert">${w}</div><div class="text">${t}</div></div>`;
  const filterKnopf = k => { const n = E.filter(E_FILTER[k][1]).length; return !k || ['b', 'd', 'p'].includes(k) || n || f.zeig === k ? `<button data-ef="${k}" class="${f.zeig === k ? 'aktiv' : ''}">${E_FILTER[k][0]}<span class="zahl">${n}</span></button>` : ''; };
  let letzter = '';
  inhalt().innerHTML = `
    <h1>Einkauf</h1>
    <div class="aktionsleiste keindruck">
      <button class="knopf" onclick="einkaufDialog()">＋ Einkauf erfassen</button>
      <button class="knopf zwei" onclick="ausgabeDialog()">🧾 Ausgabe erfassen</button>
      <button class="knopf zwei" onclick="geheZu('ausgaben')">Alle Ausgaben ›</button></div>
    <div class="kacheln">
      ${kachel('🛒', summe(imM), `Einkauf ${new Date().toLocaleDateString('de-DE', { month: 'long' })} · ${imM.length} ›`, "einkaufPosten('monat')")}
      ${kachel('📅', summe(imJ), `Einkauf ${j} · ${imJ.length} ›`, "einkaufPosten('jahr')")}
      ${kachel('📦', eur(r2(lager.reduce((x, b) => x + b.rest * b.ekStueck, 0))), 'Eingekaufte Ware auf Lager ›', "S.filter.bereich='gewerblich';geheZu('bestand')")}
      ${kachel('🚚', summe(direkt), `Direkt an Kunden ${j} · ${direkt.length} ›`, "einkaufZeigen('d')")}</div>
    <h2>Zu erledigen</h2>${zuTunHtml(zuTun(true), 'Alle Einkäufe sind eingeordnet.')}
    <div id="eMails">${mailKarten()}</div>
    <div id="eListe"><h2>Einkäufe</h2>
      <div class="chipleiste">${Object.keys(E_FILTER).map(filterKnopf).join('')}</div>
      <input id="eSuche" type="search" placeholder="Suchen: Karte, Händler, Bestellnummer …" value="${esc(f.suche)}" aria-label="Einkäufe durchsuchen">
      ${L.slice(0, f.anzahl).map(e => { const m = e.datum ? monatName(iso(e.datum).slice(0, 7)) : 'Ohne Datum', kopf = m !== letzter; letzter = m;
        return (kopf ? `<div class="tag-kopf"><span>${m}</span></div>` : '') + zeileEinkauf(e); }).join('') || '<div class="leer">Keine Einkäufe gefunden.</div>'}
      ${L.length > f.anzahl ? `<div class="knopfleiste" style="justify-content:center"><button class="knopf zwei" id="eMehr">Weitere ${L.length - f.anzahl} anzeigen</button></div>` : ''}</div>`;
  const neu = () => { const y = window.scrollY; seiteEinkauf(); window.scrollTo(0, y); };
  document.querySelectorAll('[data-ef]').forEach(b => b.onclick = () => { f.zeig = b.dataset.ef; f.anzahl = 20; neu(); });
  let timer = null;
  $('#eSuche').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { f.suche = e.target.value; f.anzahl = 20; neu(); const i = $('#eSuche'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  const m = $('#eMehr'); if (m) m.onclick = () => { f.anzahl += 40; neu(); };
  document.querySelectorAll('[data-einkauf]').forEach(z => z.onclick = ev => { if (!ev.target.closest('button, a')) einkaufDetail(z.dataset.einkauf); });
  mailVerbinden();
}

const wohinChip = e => { const w = wohinVon(e), offen = einordnenOffen(e);
  return `<button class="chip wohin ${offen ? 'gelb' : 'w-' + w}" onclick="wohinDialog('${esc(e.nr)}')">${offen ? '🧭 Bitte einordnen' : WOHIN[w].ic + ' ' + WOHIN[w].kurz} ▾</button>`; };

function zeileEinkauf(e) {
  const w = wohinVon(e), storno = e.status === 'Storniert', offen = direktOffen().filter(b => b.nr === e.nr);
  return `<div class="ek-zeile klickbar ${storno ? 'storno' : ''}" data-einkauf="${esc(e.nr)}">
    <div class="ek-text" title="${esc(e.positionen)}">${esc(e.positionen)}</div><b class="ek-preis">${eur(e.gesamt)}</b>
    <div class="ek-unter"><span>${dt(e.datum)}</span><span>${esc(String(e.haendler).replace(/\s*\(.*\)$/, ''))}</span></div>
    ${storno ? '<div class="ek-chips"><span class="chip rot">Storniert</span></div>' : `<div class="ek-chips">${wohinChip(e)}
      ${w !== 'p' && regel() && e.quelle !== 'Übernahme' ? `<button class="chip ${ST.d['E:' + e.nr] ? '' : 'gelb'}" onclick="herkunftDialog('${esc(e.nr)}')">${ST.d['E:' + e.nr] ? '🏦 ' + HERKUNFT[ST.d['E:' + e.nr]].kurz : '🏦 Steuerart fehlt'}</button>` : ''}
      ${offen.map(b => `<button class="chip gelb" onclick="direktDialog('${esc(b.id)}')">🔗 Verkauf zuordnen${offen.length > 1 ? ': ' + esc(b.produkt.slice(0, 18)) : ''}</button>`).join('')}</div>`}</div>`;
}

function einkaufDetail(nr) {
  const e = S.d.E.find(x => x.nr === nr); if (!e) return;
  const B = artikelZu(nr), z = (k, w) => w ? `<tr><td>${k}</td><td style="white-space:normal">${w}</td></tr>` : '';
  dialog(`<h2 style="margin-top:0">Einkauf ${esc(nr)}</h2><div class="ek-chips" style="margin-bottom:10px">${e.status === 'Storniert' ? '<span class="chip rot">Storniert</span>' : wohinChip(e)}</div>
    <div class="liste">${B.map(b => `<div class="eintrag ohne-av"><div class="haupt" style="white-space:normal">${b.menge}× ${esc(b.produkt)}</div><div class="rechts">${eur(b.ekGesamt)}</div>
      <div class="unter"><span>${eur(b.ekStueck)}/Stk</span><span>${b.verkauft} verkauft</span>${lagerArtikel(b) ? `<span>${b.rest} auf Lager</span>` : ''}<span class="mono">${esc(b.id)}</span></div></div>`).join('') || `<div>${esc(e.positionen)}</div>`}</div>
    <table style="margin-top:12px">${z('Datum', dt(e.datum))}${z('Händler', esc(e.haendler))}${z('Shop', esc(e.shop))}${z('Bestellnummer', esc(e.bestellnr))}${z('Zahlungsart', esc(e.zahlungsart))}
      ${z('Ware', eur(e.warenwert))}${z('Versand', eur(e.versand))}${z('Gesamt', '<b>' + eur(e.gesamt) + '</b>')}
      ${z('Steuerart', ST.d['E:' + nr] ? esc((HERKUNFT[ST.d['E:' + nr]] || {}).lang) : 'fehlt')}
      ${z('Beleg', e.beleg ? `<a href="${esc(e.beleg)}" target="_blank" rel="noopener">ansehen</a>` : 'keiner')}${z('Notiz', esc(e.notiz))}</table>
    <div class="knopfleiste">${regel() && e.quelle !== 'Übernahme' ? `<button class="knopf zwei" onclick="herkunftDialog('${esc(nr)}')">🏦 Steuerart</button>` : ''}<button class="knopf zwei" onclick="dialogZu()">Schließen</button></div>`);
}

// ---------- Wohin ging die Ware? ----------
const wohinWahl = (aktiv, ohneP) => `<div class="wohin-wahl">${Object.entries(WOHIN).filter(([k]) => !ohneP || k !== 'p').map(([k, w]) => `<button type="button" data-w="${k}" class="${k === aktiv ? 'aktiv' : ''}" aria-pressed="${k === aktiv}"><span class="ic">${w.ic}</span><span><b>${w.lang}</b><span class="klein leise">${w.info}</span></span></button>`).join('')}</div>`;

function wohinDialog(nr) {
  const e = S.d.E.find(x => x.nr === nr); if (!e) return;
  dialog(`<h2 style="margin-top:0">Wohin ging die Ware?</h2><div class="klein"><b>${esc(e.positionen)}</b><br>${dt(e.datum)} · ${esc(e.haendler)} · ${eur(e.gesamt)}</div>
    ${wohinWahl(einordnenOffen(e) ? '' : wohinVon(e))}<div class="knopfleiste"><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`, box => {
    box.querySelectorAll('[data-w]').forEach(b => b.onclick = async () => {
      box.querySelectorAll('button').forEach(x => { x.disabled = true; });
      if (await wohinSetzen(nr, b.dataset.w)) { dialogZu(); await laden();
        const o = b.dataset.w === 'd' ? direktOffen().filter(x => x.nr === nr) : []; if (o.length === 1) direktDialog(o[0].id); }
      else box.querySelectorAll('button').forEach(x => { x.disabled = false; });
    });
  });
}
async function wohinSetzen(nr, w) {
  const B = artikelZu(nr);
  if (w === 'p' && B.some(b => b.verkauft > 0)) { toast('Davon ist schon etwas verkauft. Ein Verkauf kann nicht an privater Ware hängen.'); return false; }
  const feld = (b, status, notiz) => ({ produkt: b.produkt, suchbegriff: b.suchbegriff, status, lagerort: b.lagerort, notiz, marktwert: b.marktwert === null ? '' : b.marktwert });
  try {
    document.body.style.cursor = 'progress';
    // Artikel in der Tabelle mitziehen, damit privat Gekauftes auch dort nicht als Bestand zählt
    for (const b of B) {
      const istP = b.status === 'Privat' && String(b.notiz).includes(PRIVAT_NOTIZ);
      if (w === 'p' && b.rest > 0 && b.status !== 'Privat') await api('artikelAendern', { artikelId: b.id, felder: feld(b, 'Privat', [b.notiz, PRIVAT_NOTIZ].filter(Boolean).join(' · ')) });
      if (w !== 'p' && istP) await api('artikelAendern', { artikelId: b.id, felder: feld(b, 'Auf Lager', String(b.notiz).replace(/( · )?privater Einkauf/, '')) });
    }
  } catch (e) { toast('Nicht gespeichert: ' + e.message); return false; }
  finally { document.body.style.cursor = ''; }
  INV_CACHE = null;
  return steuerSpeichern({ ['W:' + nr]: w }, WOHIN[w].ic + ' ' + WOHIN[w].kurz + ' gespeichert');
}

// ---------- Direkt-Ware einem Verkauf zuordnen ----------
function direktDialog(artikelId) {
  const b = S.d.B.find(x => x.id === artikelId); if (!b) return;
  const zu = id => S.d.Z.filter(z => z.verkaufId === id && z.menge > 0);
  const K = S.d.V.filter(v => aktiv(v) && v.status !== 'Unbezahlt' && !zu(v.id).some(z => /^E-/.test(z.artikelId)) && (!b.datum || Math.abs(v.datum - b.datum) < 45 * 864e5))
    .map(v => ({ v, s: aehnlich(v.artikel, b.produkt) + (b.produkt.includes(v.bestellnr) ? 5 : 0) })).sort((x, y) => y.s - x.s || y.v.datum - x.v.datum);
  dialog(`<h2 style="margin-top:0">Zu welchem Verkauf?</h2><div class="klein"><b>${esc(b.produkt)}</b><br>Einkauf ${eur(b.ekStueck)}/Stk · ${b.rest} Stk offen</div>
    ${b.rest > 1 ? `<label>Stück für diesen Verkauf</label><input id="dMenge" type="number" min="1" max="${b.rest}" value="1">` : ''}
    <label>Verkauf</label><input id="dSuche" type="search" placeholder="Käufer, Karte oder Bestellnummer"><div class="auswahl" id="dListe"></div>
    <div class="knopfleiste"><button class="knopf zwei" onclick="dialogZu()">Später</button></div>`, box => {
    const liste = q => {
      const T = K.filter(k => !q || [k.v.artikel, k.v.kaeufer, k.v.bestellnr].join(' ').toLowerCase().includes(q)).slice(0, 20);
      $('#dListe', box).innerHTML = T.map(k => `<button data-v="${esc(k.v.id)}"><b>${esc(k.v.artikel)}</b><br><span class="klein leise">${dt(k.v.datum)} · ${esc(k.v.kaeufer)} · ${eur(umsatzVon(k.v))}${zu(k.v.id).length ? ' · hängt an ' + esc(zu(k.v.id).map(z => z.artikelId).join(', ')) : ''}</span></button>`).join('') || '<div class="leise klein">Kein passender Verkauf gefunden.</div>';
      box.querySelectorAll('[data-v]').forEach(x => x.onclick = () => waehlen(x.dataset.v));
    };
    const waehlen = async id => {
      const alt = zu(id), v = S.d.V.find(x => x.id === id), menge = $('#dMenge', box) ? Number($('#dMenge', box).value) : 1;
      if (!(menge >= 1 && menge <= b.rest)) return toast('Bitte 1 bis ' + b.rest + ' Stück eintragen.');
      if (alt.length > 1) return toast('An diesem Verkauf hängen mehrere Artikel. Bitte unter „Verkäufe“ ändern.');
      if (!confirm('„' + b.produkt + '“ zum Verkauf an ' + (v.kaeufer || 'unbekannt') + ' zuordnen?' + (alt.length ? '\n\nBisher hängt dort ' + alt[0].artikelId + '. Das wird ersetzt. Die Stückzahl von ' + alt[0].artikelId + ' ändert sich dabei nicht.' : ''))) return;
      try {
        document.body.style.cursor = 'progress';
        if (alt.length) await api('zuordnungLoeschen', { verkaufId: id });
        await api('zuordnen', { verkaufId: id, artikelId, menge });
        dialogZu(); toast('Zugeordnet'); await laden();
      } catch (e) { toast('Fehler: ' + e.message); await laden(); }
      finally { document.body.style.cursor = ''; }
    };
    liste(''); $('#dSuche', box).oninput = e => liste(e.target.value.trim().toLowerCase());
  });
}

// ---------- Einkauf erfassen (Fenster) ----------
function einkaufDialog() {
  let n = 1, wohin = 'b';
  dialog(`<h2 style="margin-top:0">Einkauf erfassen</h2>
    <div id="ePos">${positionHtml(0)}</div>
    <button class="link-knopf" id="ePlus">＋ weiteres Produkt</button>
    <div class="reihe"><div><label>Händler / Verkäufer</label><input id="eHaendler" placeholder="z. B. Smyths, Nutzername …"></div>
      <div><label>Versand €</label><input id="eVersand" inputmode="decimal" placeholder="0,00"></div></div>
    <label>Wohin geht die Ware?</label>${wohinWahl('b', true)}
    ${regel() ? `<label>Woher ist die Ware? (für die Steuer)</label><select id="eHerkunft">${HERKUNFT_WAHL('')}</select>` : ''}
    <details class="mehr"><summary>Mehr Angaben: Datum, Zahlung, Beleg …</summary>
      <div class="reihe"><div><label>Datum</label><input id="eDatum" type="date" value="${iso()}"></div>
        <div><label>Zahlungsart</label><select id="eZahl">${ZAHLUNG.map(z => `<option>${z}</option>`).join('')}</select></div></div>
      <div class="reihe"><div><label>Shop / Plattform</label><input id="eShop" placeholder="Amazon, eBay, Cardmarket …"></div>
        <div><label>Bestellnummer</label><input id="eBest"></div></div>
      <label>Beleg (Foto oder PDF)</label><input id="eBeleg" type="file" accept="image/*,application/pdf">
      <label>Notiz</label><input id="eNotiz"></details>
    <div class="summe"><span>Gesamt</span><span id="eSumme">0,00 €</span></div>
    <div class="knopfleiste"><button class="knopf" id="eSpeichern">Einkauf speichern</button><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`, box => {
    $('#dialog').onclick = null;   // Eingaben nicht durch Tippen daneben verlieren
    const summe = () => { let s = zahlEin($('#eVersand', box).value);
      box.querySelectorAll('.position').forEach(p => { s += zahlEin($('.pPreis', p).value) * (Number($('.pMenge', p).value) || 1); }); $('#eSumme', box).textContent = eur(r2(s)); };
    box.oninput = summe;
    $('#ePlus', box).onclick = () => $('#ePos', box).insertAdjacentHTML('beforeend', positionHtml(n++));
    box.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { wohin = b.dataset.w; box.querySelectorAll('[data-w]').forEach(x => { x.classList.toggle('aktiv', x === b); x.setAttribute('aria-pressed', x === b); }); });
    $('#eSpeichern', box).onclick = async () => {
      const pos = [...box.querySelectorAll('.position')].map(p => ({ produkt: $('.pProdukt', p).value.trim(), kategorie: $('.pKat', p).value, menge: Number($('.pMenge', p).value) || 1,
        preisStueck: zahlEin($('.pPreis', p).value), suchbegriff: $('.pSuch', p).value.trim() })).filter(p => p.produkt);
      if (!pos.length) return toast('Bitte mindestens ein Produkt eintragen.');
      if (pos.some(p => !p.preisStueck)) return toast('Bitte bei jedem Produkt einen Preis eintragen.');
      const herkunft = $('#eHerkunft', box) ? $('#eHerkunft', box).value : '';
      if ($('#eHerkunft', box) && !herkunft && !confirm('Steuerart fehlt noch. Trotzdem speichern? Du kannst sie später nachtragen.')) return;
      const daten = { datum: $('#eDatum', box).value, haendler: $('#eHaendler', box).value.trim(), shop: $('#eShop', box).value.trim(), bestellnr: $('#eBest', box).value.trim(),
        zahlungsart: $('#eZahl', box).value, versand: zahlEin($('#eVersand', box).value), notiz: $('#eNotiz', box).value.trim(), positionen: pos };
      const btn = $('#eSpeichern', box); btn.disabled = true; btn.textContent = 'Speichere …';
      try {
        daten.beleg = await belegLesen($('#eBeleg', box).files[0]);
        const erg = await speichern('einkaufNeu', daten, 'Einkauf gespeichert'), nr = erg && erg.ergebnis && erg.ergebnis.belegNr;
        if (nr) { await steuerSpeichern(Object.assign({ ['W:' + nr]: wohin }, herkunft ? { ['E:' + nr]: herkunft } : {})); INV_CACHE = null; zeichnen();
          const o = wohin === 'd' ? direktOffen().filter(b => b.nr === nr) : []; if (o.length === 1) direktDialog(o[0].id); }
      } catch (e) { btn.disabled = false; btn.textContent = 'Einkauf speichern'; }
    };
  });
}

// ---------- Startseite ----------
function seiteStart() {
  const j = S.jahr = new Date().getFullYear(), k = jahresZahlen(j), monat = iso().slice(0, 7), dia = monatsDiagramm(j), alt = ladenhueter();
  const heute = S.d.V.filter(v => aktiv(v) && iso(v.datum) === iso());
  const umsatzM = umsatzMonat(monat), mName = new Date().toLocaleDateString('de-DE', { month: 'long' });
  const gewinnM = r2(S.d.V.filter(v => v.monat === monat && aktiv(v)).reduce((s, v) => s + (v.gewinn || 0), 0));
  const zuletzt = S.d.V.slice().sort((a, b) => b.datum - a.datum).slice(0, 5);
  inhalt().innerHTML = `
    <div class="hero"><div class="klickbar" onclick="auswertung({jahr:${j},monate:['${monat}']})"><div class="label">Umsatz ${mName} ›</div><div class="gross">${eur(umsatzM)}</div></div>
      <div class="reihe-h">
        <div class="pille klickbar" data-kz="gewinn"><div class="k">Gewinn ${mName} ›</div><div class="w">${eur(gewinnM)}</div></div>
        <div class="pille klickbar" id="stHeute"><div class="k">Heute verkauft ›</div><div class="w">${heute.length} · ${eur(r2(heute.reduce((s, v) => s + umsatzVon(v), 0)))}</div></div>
        <div class="pille klickbar" onclick="auswertung({jahr:${j},monate:[]})"><div class="k">Umsatz ${j} ›</div><div class="w">${eur(k.umsatz)}</div></div>
        <div class="pille klickbar" onclick="euerPosten('gewinn',${j})"><div class="k">Gewinn ${j} ›</div><div class="w">${eur(k.gewinn)}</div></div></div></div>
    <div class="schnell2 keindruck">
      <button onclick="einkaufDialog()"><span class="ic">🛒</span>Einkauf erfassen</button><button onclick="ausgabeDialog()"><span class="ic">🧾</span>Ausgabe erfassen</button>
      <button onclick="geheZu('rechnungen')"><span class="ic">📄</span>Rechnungen</button><button onclick="invNeuDialog('gewerblich')"><span class="ic">🃏</span>Karte in Bestand</button></div>
    <h2>Zu erledigen</h2>${zuTunHtml(zuTun(), 'Alles erledigt.')}
    <div class="raster zwei">
      <div class="karte"><div class="karte-kopf"><h3>Umsatz pro Monat</h3><span class="leise klein">${j}</span></div>${dia.html}${budgetLegende()}</div>
      <div style="display:flex;flex-direction:column;gap:14px">${regel() ? steuerKarte() : budgetKarte() + `<div class="karte"><div class="karte-kopf"><h3>Kleinunternehmer-Grenze</h3></div>${grenzeRing(k)}</div>`}
        <div class="kacheln zweier">${gewKachel()}${samKachel()}</div></div></div>
    <h2>Zuletzt verkauft</h2>${zuletzt.length ? verkaufListe(zuletzt) : '<div class="leer">Noch keine Verkäufe.</div>'}
    <p class="klein"><a href="#" onclick="geheZu('verkaeufe');return false">Alle Verkäufe →</a></p>
    <details class="karte aufklapp"><summary>Umsatz nach Konto · ${j}</summary>${kontoBalken(k.V)}</details>
    ${alt.length ? `<details class="karte aufklapp"><summary>⏳ Ladenhüter <span class="chip gelb">${alt.length}</span></summary><p class="leise klein">Länger als ${LADENHUETER_TAGE} Tage im Bestand.</p><div class="bk-raster">${alt.slice(0, 8).map(zeileBestand).join('')}</div>
      ${alt.length > 8 ? `<p class="klein"><a href="#" onclick="invFilterSetzen({sort:'alter'});S.filter.bereich='gewerblich';geheZu('bestand');return false">Alle ${alt.length} →</a></p>` : ''}</details>` : ''}
    ${S.d.e.fehler && S.d.e.fehler !== '–' ? `<div class="hinweis klein">Letzter Abruf meldet: ${esc(S.d.e.fehler)}</div>` : ''}`;
  dia.verbinden();
  kzVerbinden(S.d.V.filter(v => v.monat === monat), monatName(monat)); $('#stHeute').onclick = () => kennzahl('umsatz', heute, 'heute');
  document.querySelectorAll('[data-konto]').forEach(z => z.onclick = () => auswertung({ jahr: j, monate: [], konto: z.dataset.konto }));
  document.querySelectorAll('main [data-artikel]').forEach(z => z.onclick = () => artikelDialog(z.dataset.artikel));
  aktionenVerbinden();
}

// ---------- Menü „Mehr“ (Handy) ----------
function mehrDialog() {
  const pakete = zuVersenden().filter(v => !erledigtListe()[v.id]).length;
  const G = [['Verkauf', [['📮', 'Pakete', "geheZu('versand')", pakete], ['📄', 'Rechnungen', "geheZu('rechnungen')"], ['📈', 'Auswertung', 'auswertung()']]],
    ['Einkauf & Kosten', [['🧾', 'Ausgaben', "geheZu('ausgaben')"], ['✂️', 'Was kann ich absetzen?', "steuerTab('absetzen')"]]],
    ['Finanzen', [['📊', 'Berichte', "geheZu('berichte')"], ['🏛️', 'Steuer', "steuerTab('ueberblick')"], ['🏦', 'Steuer-Topf', "geheZu('topf')"], ['📝', 'Steuererklärung', "geheZu('steuer')"], ['☑️', 'Steuer-Aufgaben', "steuerTab('aufgaben')"]]],
    ['Ware', [['💎', 'Private Sammlung', 'samOeffnen()']]],
    ['App', [['🌓', 'Hell / Dunkel', 'designDialog()', 0, true]]]];
  dialog(`<div class="titelzeile"><h2 style="margin:0">Mehr</h2><button class="knopf zwei klein" style="margin:0" onclick="dialogZu()">Schließen</button></div>
    ${G.map(([t, L]) => `<h3 class="mehr-titel">${t}</h3><div class="mehr-raster">${L.map(x => `<button onclick="${x[4] ? '' : 'dialogZu();'}${x[2]}"><span class="ic">${x[0]}</span><span>${x[1]}</span>${x[3] ? `<b class="tun-zahl">${x[3]}</b>` : ''}</button>`).join('')}</div>`).join('')}`);
}
Object.assign(window, { einkaufDialog, einkaufZeigen, wohinDialog, direktDialog, mehrDialog });
