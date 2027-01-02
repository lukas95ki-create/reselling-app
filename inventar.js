/* Reselling-Buch – Bestand: einheitliche Übersicht für Gewerblich + Privat (Kategorien, Filter, Liste).
 * Quellen:  Gewerblich = Verkaufsbestand der Google-Tabelle (S.d.B) + gewerbliche Einträge der Sammlungsliste
 *           (nur wenn nicht schon in der Tabelle) + EX-Karten aus der Excel-Liste (in data/sammlung.enc)
 *           Privat     = Sammlungsliste (Sealed + Karten)
 * Doppelte zählen nicht doppelt: Eine Karte, die privat UND in der EX-Liste steht, wird gewerblich um die private Menge gekürzt.
 * Wird vor app.js geladen; nutzt dessen Hilfen (eur, esc, r2, S, $, …) erst beim Aufruf.
 */
'use strict';

const INV_KATS = [
  { k: 'display', n: 'Display / Booster-Box', ic: '📦' },
  { k: 'bundle', n: 'Booster-Bundle', ic: '🎁' },
  { k: 'etb', n: 'ETB / TTB', ic: '🧰' },
  { k: 'kollektion', n: 'Kollektion / Tin', ic: '🗃️' },
  { k: 'sonstiges', n: 'Booster / Blister / Sonstiges', ic: '🎴' },
  { k: 'karten', n: 'Einzelkarten', ic: '🃏' },
  { k: 'sport', n: 'Sportkarten', ic: '⚽' }];
const INV_UNTER = [
  { k: 'ex', n: 'EX-Karten (Doppelselten)' }, { k: 'pikachu', n: 'Pikachu-Rares (30th)' }, { k: 'promo', n: 'Promos' },
  { k: 'fullart', n: 'Full Arts / SAR / IR' }, { k: 'graded', n: 'Graded' }, { k: 'sonst', n: 'Sonstige Karten' }];
const INV_SPRACHEN = { Deutsch: '🇩🇪', Englisch: '🇬🇧', Japanisch: '🇯🇵', Koreanisch: '🇰🇷', Chinesisch: '🇨🇳', Französisch: '🇫🇷', Spanisch: '🇪🇸', Italienisch: '🇮🇹', Unbekannt: '🏳️' };
const INV_SORT = { wert: 'Wert ↓', preis: 'Preis/Stk ↓', name: 'Name A–Z', set: 'Set', alter: 'Alter im Bestand' };
const BUNDLE_GRENZE = 0.5;

// ---------- Hilfen ----------
const invZahl = v => (typeof v === 'number' && isFinite(v)) ? v : (v !== null && v !== undefined && v !== '' && isFinite(Number(v)) ? Number(v) : null);
function invSprache(s) {
  const t = String(s || '').toLowerCase().replace('?', '').trim();
  if (!t) return 'Unbekannt';
  if (/^(de|deu|deutsch|german)/.test(t)) return 'Deutsch';
  if (/^(en|eng|englisch|english)/.test(t)) return 'Englisch';
  if (/^(jp|ja|jap|japanisch|japanese)/.test(t)) return 'Japanisch';
  if (/^(kr|ko|kor|koreanisch|korean)/.test(t)) return 'Koreanisch';
  if (/^(cn|zh|chin|s-chin|t-chin)/.test(t)) return 'Chinesisch';
  if (/^(fr|franz|french)/.test(t)) return 'Französisch';
  if (/^(es|span)/.test(t)) return 'Spanisch';
  if (/^(it|ital)/.test(t)) return 'Italienisch';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const invFlagge = s => INV_SPRACHEN[s] || '🏳️';
const invNorm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/pokémon|pokemon/g, ' ').replace(/[^a-z0-9äöüß]+/g, ' ').trim();
const invNr = s => { const m = String(s || '').match(/(\d+)/); return m ? String(Number(m[1])) : ''; };

// Kategorie aus der Sammlungsliste (Spalte „Kategorie“)
function invKatSammlung(k) {
  const t = String(k || '').toLowerCase();
  if (/bundle/.test(t)) return 'bundle';
  if (/top.?trainer|elite|etb|ttb/.test(t)) return 'etb';
  if (/display|booster.?box|hobby box/.test(t)) return 'display';
  if (/kollektion|collection|tin|premium/.test(t)) return 'kollektion';
  return 'sonstiges';
}
// Kategorie aus dem Produktnamen der Verkaufstabelle
function invKatBuch(name) {
  const a = produktart(name);
  return { 'Display / Booster-Box': 'display', 'Top-Trainer-Box': 'etb', 'Booster-Bundle': 'bundle', 'Kollektion / Tin': 'kollektion', 'Einzelkarte': 'karten' }[a] || 'sonstiges';
}
// Sportkarten (Topps, Match Attax, Panini …) liegen in denselben Reitern wie die TCG-Karten; erkannt am Set, sonst an Seltenheit „Sportkarte“
const INV_SPORT = /\b(topps|match attax|panini|donruss|upper deck|sportkarten?)\b/i;
const invIstSport = (set, seltenheit) => { const t = String(set || '') + ' ' + String(seltenheit || ''); return INV_SPORT.test(t) && !/pok[eé]mon/i.test(t); };
const invKatKarte = (set, seltenheit) => invIstSport(set, seltenheit) ? 'sport' : 'karten';
function invUnter(name, set, seltenheit, zustand) {
  const n = String(name || ''), s = String(set || ''), r = String(seltenheit || '').toLowerCase(), z = String(zustand || '');
  if (/\b(psa|bgs|cgc|tag|ace)\s*\d/i.test(z + ' ' + n)) return 'graded';
  if (/doppelselten|double rare/.test(r)) return 'ex';
  if (/pikachu/.test(r)) return 'pikachu';
  if (/promo/.test(r)) return 'promo';
  if (/full art|ultra|illustration|special|sar|sir|\bir\b|\bar\b|hyper|secret/.test(r)) return 'fullart';
  if (/\((sar|sir|ar|ir|fa|full art|alt art)\)/i.test(n)) return 'fullart';
  if (/promo/i.test(n + ' ' + s)) return 'promo';
  if (/pikachu/i.test(n) && /30/.test(s)) return 'pikachu';
  if (/-ex\b|\bex\b|-gx\b|\bv\b|vmax|vstar/i.test(n)) return 'ex';
  return 'sonst';
}
const invSetAusName = n => { const m = String(n).replace(/^pokémon\s+/i, '').match(/^(.*?)\s+[–-]\s+/); return m ? m[1].trim() : ''; };
const invSpracheAusName = n => { const m = String(n).match(/\((Deutsch|Englisch|Japanisch|Koreanisch|Chinesisch|Spanisch|Französisch|Italienisch)\)/i); return m ? invSprache(m[1]) : 'Unbekannt'; };
const invTage = iso => { if (!iso) return null; const d = new Date(iso); return isNaN(d) ? null : Math.max(0, Math.floor((Date.now() - d) / 864e5)); };

// „Mega-Glurak X ex“, „Glurak VMAX“, „Alola-Kokowei“ → ein Pokémon. Gleiche Namen landen in einer Gruppe.
const INV_POKE = {};
function invPokemon(name) {
  if (INV_POKE[name] !== undefined) return INV_POKE[name];
  let n = String(name || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+/g, ' ').trim();
  n = n.replace(/[\s-]+(ex|gx|v|vmax|vstar|v-union|break|lv\.?\s?x)$/i, '').replace(/^mega[\s-]+/i, '').replace(/^((?!Porygon).+)\s[XY]$/, '$1')
    .replace(/^(alola|galar|hisui|paldea)[\s-]+/i, '').replace(/^(Ns|N's|Hops|Lillys|Team Rockets|Cynthias|Mistys|Marys|Troys|Enigmaras|Heikes|Arvens|Rockos|Erikas|Strahlendes|Strahlender|Strahlende)\s+/i, '').replace(/^.*\sOgerpon$/, 'Ogerpon');
  return INV_POKE[name] = n.trim() || String(name);
}
const INV_GRUPPEN = { pokemon: ['Pokémon', e => invPokemon(e.name), (f, w) => { f.pokemon = w; }], set: ['Set', e => e.set || 'Ohne Set', (f, w) => { f.set = w; }],
  sprache: ['Sprache', e => e.sprache, (f, w) => { f.sprachen = [w]; }], unter: ['Art', e => (INV_UNTER.find(u => u.k === e.unter) || { n: 'Sonstige' }).n, (f, w) => { f.unter = (INV_UNTER.find(u => u.n === w) || {}).k || ''; }] };
const invGruppenFuer = kat => kat === 'karten' ? ['pokemon', 'set', 'sprache', 'unter'] : kat === 'sport' ? ['pokemon', 'set', 'sprache'] : ['set', 'sprache'];
const invGruppenName = (k, kat) => k === 'pokemon' && kat === 'sport' ? 'Spieler' : INV_GRUPPEN[k][0];

// ---------- Datenmodell ----------
// Eintrag: { id, quelle, bereich, kat, unter, name, set, code, sprache, anzahl, preis, ek, boxen[], tage, artikelId, bundleNein, hinweis }
let INV_CACHE = null;
function invDaten() {
  if (INV_CACHE && INV_CACHE.d === S.d && INV_CACHE.sam === SAM.d) return INV_CACHE;
  const L = [];
  // Gewerblich: Verkaufstabelle
  const buch = S.d ? imBestand() : [];
  // Gleiche Produkte (z. B. aus mehreren Einkaufszeilen) als EIN Eintrag zeigen
  const buchGruppen = {};
  buch.forEach(b => { const k = invNorm(b.produkt); (buchGruppen[k] = buchGruppen[k] || []).push(b); });
  Object.values(buchGruppen).forEach(G => {
    const b = G[0], kat = invKatBuch(b.produkt), mw = marktwertVon(b), anzahl = G.reduce((a, x) => a + x.rest, 0);
    const ekSumme = G.reduce((a, x) => a + x.rest * (x.ekStueck || 0), 0), alleEk = G.every(x => x.ekStueck);
    L.push({ id: 'b:' + b.id, quelle: 'buch', bereich: 'gewerblich', kat, unter: kat === 'karten' ? invUnter(b.produkt, '', '', '') : '',
      name: b.produkt, set: invSetAusName(b.produkt), code: '', sprache: invSpracheAusName(b.produkt), anzahl,
      preis: mw !== null && mw !== undefined ? mw : null, ek: alleEk && anzahl ? r2(ekSumme / anzahl) : (b.ekStueck || null),
      boxen: [...new Set(G.map(x => x.lagerort).filter(Boolean).map(String))], tage: Math.max(...G.map(x => tageIm(x) || 0)),
      artikelId: b.id, artikelIds: G.map(x => x.id), bundleNein: false, such: G.map(x => [x.id, x.suchbegriff].join(' ')).join(' ') });
  });
  const buchNamen = buch.map(b => invNorm(b.produkt));
  if (SAM.d) {
    // Gewerbliche Einträge der Sammlungsliste – nur wenn nicht schon in der Verkaufstabelle (sonst doppelt)
    SAM.d.gewS.forEach(p => {
      const key = invNorm(p.produkt);
      if (key && buchNamen.some(n => n.includes(key))) return;
      L.push(invAusSealed(p, 'gewerblich'));
    });
    SAM.d.gewK.forEach(p => L.push(invAusKarte(p, 'gewerblich')));
    // Privat
    SAM.d.sealed.pos.forEach(p => L.push(invAusSealed(p, 'privat')));
    SAM.d.karten.pos.forEach(p => L.push(invAusKarte(p, 'privat')));
    // EX-Karten (Excel): gleiche Karte aus mehreren Boxen zusammenfassen; private Menge abziehen
    const privatMenge = {};
    // Seit der Masterliste sind privat und gewerblich getrennte Karten – nichts mehr abziehen
    const gruppen = {};
    SAM.d.ex.forEach(p => {
      const bereich = p.bereich === 'privat' ? 'privat' : 'gewerblich';
      if (bereich === 'privat') return;   // privat kommt aus der Sammlungsliste
      const k = invKartenKey(p.karte, p.nummer || p.code, p.sprache) + '|' + String(p.seltenheit || '').toLowerCase();
      const g = gruppen[k] || (gruppen[k] = { p, anzahl: 0, wertSumme: 0, wertBekannt: true, ekSumme: 0, ekMenge: 0, boxen: new Set(), erfasst: null, nein: false, sku: [], zeilen: [] });
      if (p.id) g.zeilen.push({ id: p.id, blatt: p.blatt, box: p.box || '', anzahl: invZahl(p.anzahl) || 0, preis: invZahl(p.preis_stk), ek: invZahl(p.ek_stk) });
      const anz = invZahl(p.anzahl) || 0, pr = invZahl(p.preis_stk), w = invZahl(p.wert);
      g.anzahl += anz;
      if (w !== null) g.wertSumme += w; else if (pr !== null) g.wertSumme += pr * anz; else g.wertBekannt = false;
      if (invZahl(p.ek_stk) !== null) { g.ekSumme += invZahl(p.ek_stk) * anz; g.ekMenge += anz; }
      if (p.box) g.boxen.add(String(p.box));
      if (p.erfasst && (!g.erfasst || p.erfasst < g.erfasst)) g.erfasst = p.erfasst;
      if (/nicht/i.test(p.bundle || '')) g.nein = true;
      if (p.sku) g.sku.push(p.sku);
    });
    Object.values(gruppen).forEach(g => {
      const p = g.p, sprache = invSprache(p.sprache);
      const privatKey = invKartenKey(p.karte, p.nummer || p.code, p.sprache);
      let anzahl = g.anzahl, abgezogen = 0;
      if (privatMenge[privatKey]) { abgezogen = Math.min(anzahl, privatMenge[privatKey]); anzahl -= abgezogen; privatMenge[privatKey] -= abgezogen; }
      if (anzahl <= 0) return;
      const preis = g.wertBekannt && g.anzahl ? g.wertSumme / g.anzahl : invZahl(p.preis_stk);
      L.push({ id: 'x:' + invKartenKey(p.karte, p.nummer || p.code, p.sprache) + ':' + p.seltenheit, quelle: 'ex', bereich: 'gewerblich', kat: invKatKarte(p.set, p.seltenheit),
        unter: invUnter(p.karte, p.set, p.seltenheit, p.zustand), name: p.karte, set: p.set || '', code: p.code || p.nummer || '', sprache,
        anzahl, preis: preis !== null ? r2(preis) : null, ek: g.ekMenge === g.anzahl && g.ekMenge ? r2(g.ekSumme / g.ekMenge) : null,
        boxen: [...g.boxen].sort(), tage: invTage(g.erfasst), artikelId: '', seltenheit: p.seltenheit || '',
        bundleNein: g.nein || (preis !== null && preis > BUNDLE_GRENZE), abgezogen, such: [p.set_code, g.sku.join(' ')].join(' '), zeilen: g.zeilen, zustand: p.zustand || '', bild: p.bild || '' });
    });
  }
  INV_CACHE = { d: S.d, sam: SAM.d, L };
  return INV_CACHE;
}
const invKartenKey = (name, nummer, sprache) => invNorm(name) + '#' + invNr(nummer) + '#' + invSprache(sprache);
function invAusSealed(p, bereich) {
  return { id: 's:' + bereich + ':' + p.sprache + ':' + p.kategorie + ':' + p.produkt, quelle: 'sammlung', bereich, kat: invKatSammlung(p.kategorie), unter: '',
    name: p.produkt, typ: p.kategorie || '', set: String(p.produkt || '').replace(/\s*\(.*?\)\s*/g, ' ').trim(), code: '', sprache: invSprache(p.sprache),
    anzahl: invZahl(p.anzahl) || 0, preis: invZahl(p.preis_stk), ek: invZahl(p.ek_stk), boxen: [], tage: null, artikelId: '', bundleNein: false, such: p.kategorie || '',
    zeilen: p.id ? [{ id: p.id, blatt: p.blatt, anzahl: invZahl(p.anzahl) || 0 }] : [], notiz: p.notiz || '' };
}
function invAusKarte(p, bereich) {
  return { id: 'k:' + bereich + ':' + p.karte + ':' + p.set + ':' + p.nummer + ':' + p.sprache, quelle: 'sammlung', bereich, kat: invKatKarte(p.set, p.seltenheit), seltenheit: p.seltenheit || '',
    unter: invUnter(p.karte, p.set, '', p.zustand), name: p.karte, set: p.set || '', code: p.nummer || '', sprache: invSprache(p.sprache),
    anzahl: invZahl(p.anzahl) || 0, preis: invZahl(p.preis_stk), ek: invZahl(p.ek_stk), boxen: [], tage: null, artikelId: '',
    zustand: p.zustand || '', bild: p.bild || '', bundleNein: false, such: '', zeilen: p.id ? [{ id: p.id, blatt: p.blatt, anzahl: invZahl(p.anzahl) || 0 }] : [], notiz: p.notiz || '' };
}
// Wert eines Eintrags: Marktpreis × Anzahl; ohne Marktpreis wie bisher der EK (damit nichts mit 0 zählt)
const invWert = e => e.preis !== null ? e.preis * e.anzahl : (e.ek !== null ? e.ek * e.anzahl : 0);

// Summen für eine Liste
function invSummen(L) {
  let ek = 0, ekStk = 0, markt = 0, gewinn = 0, stk = 0;
  L.forEach(e => {
    stk += e.anzahl; markt += invWert(e);
    if (e.ek !== null) { ek += e.ek * e.anzahl; ekStk += e.anzahl; if (e.preis !== null) gewinn += (e.preis - e.ek) * e.anzahl; }
  });
  return { ek: r2(ek), ekStk, markt: r2(markt), gewinn: r2(gewinn), stk };
}

// Gewerbliche Summen für die Startseite (Einkauf · Marktwert)
function gewKachel() {
  const s = invSummen(invDaten().L.filter(e => e.bereich === 'gewerblich'));
  return `<div class="kachel klickbar" id="gewKachel" onclick="S.filter.bereich='gewerblich';geheZu('bestand')"><div class="ic">📦</div><div class="wert">${eur(s.ek)}</div><div class="text">Einkauf · Marktwert ${eur(s.markt)} ›</div></div>`;
}

// ---------- Filter (bleiben beim Wechsel Gewerblich/Privat und zwischen Seiten erhalten) ----------
const INV_FILTER_LEER = () => ({ gruppe: '', alle: false, pokemon: '', kat: '', unter: '', sprachen: [], set: '', sort: 'wert', suche: '', preis: '', box: '' });
function invFilter() {
  if (!S.filter.inv) {
    let f = null; try { f = JSON.parse(localStorage.getItem('rb_bestandfilter') || 'null'); } catch (e) { f = null; }
    S.filter.inv = Object.assign(INV_FILTER_LEER(), f || {});
  }
  return S.filter.inv;
}
function invFilterSpeichern() { try { localStorage.setItem('rb_bestandfilter', JSON.stringify(S.filter.inv)); } catch (e) { /* egal */ } }
function invFilterSetzen(teil) { S.filter.inv = Object.assign(INV_FILTER_LEER(), teil || {}); invFilterSpeichern(); }
window.invFilterSetzen = invFilterSetzen;

function invAnwenden(L, f, ohne) {
  const s = (f.suche || '').trim().toLowerCase();
  return L.filter(e => {
    if (ohne !== 'kat' && f.kat && e.kat !== f.kat) return false;
    if (f.kat === 'karten' && f.unter && e.unter !== f.unter) return false;
    if (f.kat && f.pokemon && invPokemon(e.name) !== f.pokemon) return false;
    if (ohne !== 'sprache' && f.sprachen.length && !f.sprachen.includes(e.sprache)) return false;
    if (ohne !== 'set' && f.set && e.set !== f.set) return false;
    if (ohne !== 'box' && f.box && !e.boxen.includes(f.box)) return false;
    if (f.kat === 'karten' && f.preis) {
      if (e.preis === null) return false;
      if (f.preis === 'ueber' && !(e.preis > BUNDLE_GRENZE)) return false;
      if (f.preis === 'bis' && !(e.preis <= BUNDLE_GRENZE)) return false;
    }
    if (s && ![e.name, e.set, e.code, e.typ, e.seltenheit, e.such, e.boxen.join(' ')].join(' ').toLowerCase().includes(s)) return false;
    return true;
  });
}
const INV_SORTIERER = {
  wert: (a, b) => invWert(b) - invWert(a),
  preis: (a, b) => (b.preis === null ? -1 : b.preis) - (a.preis === null ? -1 : a.preis),
  name: (a, b) => a.name.localeCompare(b.name, 'de'),
  set: (a, b) => (a.set || '~').localeCompare(b.set || '~', 'de') || String(a.code).localeCompare(String(b.code), 'de', { numeric: true }),
  alter: (a, b) => (b.tage === null ? -1 : b.tage) - (a.tage === null ? -1 : a.tage)
};

// ---------- Seite ----------
let INV_ANZAHL = 150;   // so viele Zeilen sofort, Rest per „Mehr anzeigen“
function seiteInventar() {
  const bereich = bestandBereich(), f = invFilter();
  const alle = invDaten().L.filter(e => e.bereich === bereich);
  const L = invAnwenden(alle, f).sort(INV_SORTIERER[f.sort] || INV_SORTIERER.wert);
  const sum = invSummen(L);
  // Ebenen: Kategorien → Gruppen (Pokémon, Set, Sprache, Art) → Einträge. Suche oder „Alle anzeigen“ springt direkt zur Liste.
  const gruppen = f.kat ? invGruppenFuer(f.kat) : [], gewaehlt = !!(f.pokemon || f.set || f.sprachen.length || f.unter || f.preis || f.box);
  if (f.kat && !f.alle && !f.gruppe && !gewaehlt) f.gruppe = gruppen[0];
  const zeigGruppen = !!(f.kat && f.gruppe && gruppen.includes(f.gruppe) && !f.suche && !f.alle), zeigListe = !zeigGruppen && !!(f.kat || f.alle || f.suche || gewaehlt);
  const gefiltert = !!(f.pokemon || f.kat || f.sprachen.length || f.set || f.suche || f.box || f.preis || f.unter);
  const samFehlt = !SAM.d;

  // Kategorien (Werte über den ganzen Bereich, mit den übrigen Filtern außer Kategorie)
  const basisKat = invAnwenden(alle, f, 'kat');
  const katKarten = INV_KATS.map(k => {
    const K = basisKat.filter(e => e.kat === k.k), s = invSummen(K);
    return `<button class="inv-kat ${f.kat === k.k ? 'aktiv' : ''} ${K.length ? '' : 'leer'}" data-kat="${k.k}">
      <span class="ic">${k.ic}</span><span class="n">${k.n}</span><b>${eur(s.markt)}</b><span class="klein">${s.stk} Stk</span></button>`;
  }).join('');

  // Auswahl-Optionen nur aus vorhandenen Einträgen (der aktuellen Kategorie)
  const inKat = f.kat ? alle.filter(e => e.kat === f.kat) : alle;
  const sprachen = [...new Set(inKat.map(e => e.sprache))].sort((a, b) => Object.keys(INV_SPRACHEN).indexOf(a) - Object.keys(INV_SPRACHEN).indexOf(b));
  const sets = [...new Set(invAnwenden(inKat, Object.assign({}, f, { set: '' })).map(e => e.set).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de'));
  const boxen = [...new Set(inKat.flatMap(e => e.boxen))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  const unterZahl = {}; inKat.forEach(e => { if (e.kat === 'karten') unterZahl[e.unter] = (unterZahl[e.unter] || 0) + e.anzahl; });

  // Aktive Filter als Chips
  const chips = [];
  if (f.kat) chips.push(['kat', INV_KATS.find(k => k.k === f.kat).n]);
  if (f.kat === 'karten' && f.unter) chips.push(['unter', INV_UNTER.find(u => u.k === f.unter).n]);
  f.sprachen.forEach(s => chips.push(['sprache:' + s, invFlagge(s) + ' ' + s]));
  if (f.pokemon) chips.push(['pokemon', f.pokemon]);
  if (f.set) chips.push(['set', 'Set: ' + f.set]);
  if (f.box) chips.push(['box', 'Box ' + f.box]);
  if (f.kat === 'karten' && f.preis) chips.push(['preis', f.preis === 'ueber' ? 'über 0,50 €' : 'bis 0,50 €']);
  if (f.suche) chips.push(['suche', '„' + f.suche + '“']);

  const sichtbar = L.slice(0, INV_ANZAHL);
  const privatExtra = bereich === 'privat' ? invPrivatKopf() : '';
  const exHinweis = bereich === 'gewerblich' && SAM.d && SAM.d.ex.length
    ? `<span class="leise klein">EX-Karten-Liste: Stand ${samDatum(SAM.d.exStand)}</span>` : '';

  const katInfo = INV_KATS.find(k => k.k === f.kat);
  let gruppenHtml = '';
  if (zeigGruppen) {
    const G = {}; L.forEach(e => { const k = INV_GRUPPEN[f.gruppe][1](e), g = G[k] || (G[k] = { stk: 0, wert: 0, n: 0, sp: {}, bild: '' }); g.stk += e.anzahl; g.wert += invWert(e); g.n++; g.sp[e.sprache] = 1; if (!g.bild && e.bild && f.gruppe === 'pokemon') g.bild = e.bild; });
    gruppenHtml = `<div class="grp-raster">${Object.entries(G).sort((a, b) => f.sort === 'name' ? a[0].localeCompare(b[0], 'de') : b[1].wert - a[1].wert).map(([k, g]) => `<button data-gw="${esc(k)}">
      ${g.bild && /^https:/.test(g.bild) ? `<img src="${esc(g.bild)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<span class="grp-t"><b>${f.gruppe === 'sprache' ? invFlagge(k) + ' ' : ''}${esc(k)}</b><span class="klein leise">${g.stk.toLocaleString('de-DE')} Stk${g.n > 1 ? ' · ' + g.n + ' verschiedene' : ''}</span>
      <span class="klein">${f.gruppe === 'sprache' ? '' : Object.keys(g.sp).map(invFlagge).join(' ')}</span></span><span class="grp-w">${eur(r2(g.wert))}</span></button>`).join('')}</div>`;
  }
  inhalt().innerHTML = `
    ${f.kat || f.alle ? `<nav class="pfad" aria-label="Pfad"><button data-pfad="0">Bestand</button>${f.kat ? `<span>›</span>${gewaehlt ? `<button data-pfad="1">${katInfo.n}</button><span>›</span><b>${esc(f.pokemon || f.set || f.sprachen.join(', ') || (INV_UNTER.find(u => u.k === f.unter) || {}).n || 'Auswahl')}</b>` : `<b>${katInfo.n}</b>`}` : '<span>›</span><b>Alles</b>'}</nav>` : ''}
    <div class="bestand-kopf"><h1>${f.kat ? katInfo.ic + ' ' + esc(f.pokemon || katInfo.n) : 'Bestand'}</h1>${bereichUmschalter()}<button class="knopf klein keindruck" id="invNeu">+ Hinzufügen</button></div>
    ${samFehlt && bereich === 'privat' ? `<div class="karte"><div class="leer">${SAM.status === 'fehler' ? 'Keine Daten – die Sammlung konnte nicht geladen werden.' : 'Lade …'}</div></div>` : ''}
    <div class="hero${f.kat || f.alle ? ' flach' : ''}" style="padding:18px 20px">
      <div class="label">Marktwert${gefiltert ? ' · gefiltert' : ''}</div>
      <div class="gross klickbar" data-iz="wert" style="font-size:34px">${eur(sum.markt)} ›</div>
      <div class="reihe-h">
        <div class="pille klickbar" data-iz="ek"><div class="k">Einkaufswert ›${sum.ekStk < sum.stk ? ` (EK für ${sum.ekStk} von ${sum.stk} Stk)` : ''}</div><div class="w">${eur(sum.ek)}</div></div>
        <div class="pille klickbar" data-iz="gewinn"><div class="k">möglicher Gewinn ›${sum.ekStk < sum.stk ? ' (nur mit EK)' : ''}</div><div class="w">${eur(sum.gewinn)}</div></div>
        <div class="pille klickbar" data-iz="stk"><div class="k">Stück ›</div><div class="w">${sum.stk.toLocaleString('de-DE')}</div></div>
      </div>
    </div>
    ${f.kat || f.alle ? '' : privatExtra}
    ${f.kat || f.alle ? '' : `<div class="inv-kats">${katKarten}</div><div class="knopfleiste keindruck" style="margin:0 0 12px"><button class="knopf zwei" id="invAlles">Alles auf einmal anzeigen (${alle.length})</button></div>`}
    ${f.kat ? `<div class="segment grp-wahl keindruck">${gruppen.map(g => `<button data-gr="${g}" class="${zeigGruppen && f.gruppe === g ? 'aktiv' : ''}">${invGruppenName(g, f.kat)}</button>`).join('')}<button data-gr="-" class="${zeigGruppen ? '' : 'aktiv'}">Alle Einträge</button></div>` : ''}
    <div class="inv-filter keindruck">
      <input id="invSuche" type="search" placeholder="Suchen: Name, Set-Code, Kartencode …" value="${esc(f.suche)}">
      <div class="inv-reihe" ${zeigListe ? '' : 'hidden'}>
        <select id="invSet"><option value="">Alle Sets / Serien</option>${sets.map(s => `<option ${s === f.set ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <select id="invSort">${Object.entries(INV_SORT).map(([k, n]) => `<option value="${k}" ${f.sort === k ? 'selected' : ''}>Sortieren: ${n}</option>`).join('')}</select>
        ${boxen.length ? `<select id="invBox"><option value="">Alle Boxen</option>${boxen.map(b => `<option value="${esc(b)}" ${b === f.box ? 'selected' : ''}>Box ${esc(b)}</option>`).join('')}</select>` : ''}
      </div>
      ${sprachen.length > 1 && zeigListe ? `<div class="chipleiste">${sprachen.map(s => `<button data-sprache="${esc(s)}" class="${f.sprachen.includes(s) ? 'aktiv' : ''}">${invFlagge(s)} ${esc(s)}</button>`).join('')}</div>` : ''}
      ${f.kat === 'karten' && zeigListe ? `
        <div class="chipleiste">${INV_UNTER.filter(u => unterZahl[u.k]).map(u => `<button data-unter="${u.k}" class="${f.unter === u.k ? 'aktiv' : ''}">${u.n}<span class="zahl">${unterZahl[u.k]}</span></button>`).join('')}</div>
        <div class="segment inv-preis"><button data-preis="" class="${!f.preis ? 'aktiv' : ''}">Alle Preise</button><button data-preis="ueber" class="${f.preis === 'ueber' ? 'aktiv' : ''}">über 0,50 €</button><button data-preis="bis" class="${f.preis === 'bis' ? 'aktiv' : ''}">bis 0,50 €</button></div>` : ''}
    </div>
    ${chips.length && zeigListe ? `<div class="inv-aktiv">${chips.map(([k, n]) => `<button class="chip-x" data-weg="${esc(k)}">${esc(n)} <span aria-hidden="true">✕</span></button>`).join('')}
      <button class="link-knopf" id="invReset">Alle zurücksetzen</button></div>` : ''}
    ${gruppenHtml}
    <div class="inv-info" ${zeigListe ? '' : 'hidden'}><span class="leise klein">${L.length} ${L.length === 1 ? 'Eintrag' : 'Einträge'} · ${sum.stk.toLocaleString('de-DE')} Stk${bereich === 'gewerblich' ? ' · Eintrag mit Artikel-ID antippen für Details' : ''}</span>${exHinweis}</div>
    <div class="liste" id="invListe">${!zeigListe ? '' : sichtbar.map(invZeile).join('') || `<div class="leer">${alle.length ? 'Nichts gefunden – Filter anpassen.' : 'Kein Bestand.'}</div>`}</div>
    ${zeigListe && L.length > sichtbar.length ? `<div class="knopfleiste" style="justify-content:center"><button class="knopf zwei" id="invMehr">Weitere ${L.length - sichtbar.length} anzeigen</button></div>` : ''}`;

  // Ereignisse
  const neu = () => { invFilterSpeichern(); INV_ANZAHL = 150; seiteInventar(); };
  bereichVerbinden();
  const ebene = fn => { verlaufMerken(); fn(); history.replaceState(Object.assign(verlaufStand(), { y: 0 }), ''); neu(); window.scrollTo(0, 0); };
  const leeren = () => Object.assign(f, { pokemon: '', unter: '', preis: '', set: '', box: '', sprachen: [], suche: '', alle: false, gruppe: '' });
  document.querySelectorAll('main .inv-kat').forEach(b => b.onclick = () => ebene(() => { leeren(); f.kat = b.dataset.kat; }));
  document.querySelectorAll('[data-pfad]').forEach(b => b.onclick = () => ebene(() => { leeren(); if (b.dataset.pfad === '0') f.kat = ''; }));
  document.querySelectorAll('[data-gr]').forEach(b => b.onclick = () => ebene(() => { const g = b.dataset.gr; f.alle = g === '-'; f.gruppe = g === '-' ? '' : g; if (g !== '-') INV_GRUPPEN[g][2](f, ''), f.sprachen = f.sprachen.filter(Boolean); }));
  document.querySelectorAll('[data-gw]').forEach(b => b.onclick = () => ebene(() => { const w = b.dataset.gw; if (f.gruppe === 'set' && w === 'Ohne Set') { f.alle = true; f.gruppe = ''; return; } INV_GRUPPEN[f.gruppe][2](f, w); f.gruppe = ''; }));
  const al = $('#invAlles'); if (al) al.onclick = () => ebene(() => { leeren(); f.kat = ''; f.alle = true; });
  document.querySelectorAll('[data-iz]').forEach(b => { tastbar(b); b.onclick = () => {
    const was = b.dataset.iz, fn = { wert: invWert, ek: e => (e.ek || 0) * e.anzahl, gewinn: e => e.ek !== null && e.preis !== null ? (e.preis - e.ek) * e.anzahl : 0, stk: e => e.anzahl }[was], T = L.filter(e => fn(e));
    postenDialog({ wert: 'Marktwert', ek: 'Einkaufswert', gewinn: 'Möglicher Gewinn', stk: 'Stück' }[was], was === 'stk' ? sum.stk.toLocaleString('de-DE') : eur({ wert: sum.markt, ek: sum.ek, gewinn: sum.gewinn }[was]),
      T.map(e => ({ t: e.name, u: [invFlagge(e.sprache), e.set !== e.name ? e.set : '', e.code, e.anzahl + '×'].filter(Boolean).join(' · '), b: was === 'stk' ? e.anzahl + '×' : eur(r2(fn(e))), s: fn(e), d: -(e.tage || 0), k: () => e.artikelId ? artikelDialog(e.artikelId) : invAendernDialog(e) })),
      was === 'ek' || was === 'gewinn' ? `<p class="klein leise">Einkaufspreis bekannt für ${sum.ekStk} von ${sum.stk} Stück</p>` : ''); }; });
  document.querySelectorAll('[data-sprache]').forEach(b => b.onclick = () => { const s = b.dataset.sprache; f.sprachen = f.sprachen.includes(s) ? f.sprachen.filter(x => x !== s) : f.sprachen.concat(s); neu(); });
  document.querySelectorAll('[data-unter]').forEach(b => b.onclick = () => { f.unter = f.unter === b.dataset.unter ? '' : b.dataset.unter; neu(); });
  document.querySelectorAll('[data-preis]').forEach(b => b.onclick = () => { f.preis = b.dataset.preis; neu(); });
  document.querySelectorAll('[data-weg]').forEach(b => b.onclick = () => {
    const k = b.dataset.weg;
    if (k.startsWith('sprache:')) f.sprachen = f.sprachen.filter(x => x !== k.slice(8));
    else if (k === 'kat') { f.kat = ''; f.unter = ''; f.preis = ''; f.pokemon = ''; }
    else f[k] = '';
    neu();
  });
  const r = $('#invReset'); if (r) r.onclick = () => { S.filter.inv = Object.assign(INV_FILTER_LEER(), { sort: f.sort }); neu(); };
  $('#invSet').onchange = e => { f.set = e.target.value; neu(); };
  $('#invSort').onchange = e => { f.sort = e.target.value; neu(); };
  const bx = $('#invBox'); if (bx) bx.onchange = e => { f.box = e.target.value; neu(); };
  let timer = null;
  $('#invSuche').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { f.suche = e.target.value; invFilterSpeichern(); INV_ANZAHL = 150; seiteInventar(); const i = $('#invSuche'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  const m = $('#invMehr'); if (m) m.onclick = () => { INV_ANZAHL += 300; seiteInventar(); };
  document.querySelectorAll('#invListe [data-artikel]').forEach(z => z.onclick = () => artikelDialog(z.dataset.artikel));
  document.querySelectorAll('#invListe [data-inv]').forEach(z => z.onclick = () => { const e = invDaten().L.find(x => x.id === z.dataset.inv); if (e) invAendernDialog(e); });
  const plus = $('#invNeu'); if (plus) plus.onclick = () => invNeuDialog(bereich);
  const liste = $('#samListe'); if (liste && SAM.d) liste.onclick = () => window.open(SAM.d.sheetUrl, '_blank', 'noopener');
}

function invZeile(e) {
  const wert = invWert(e), stufe = e.quelle === 'buch' && e.tage !== null ? ALTER_STUFEN.find(s => s.test(e.tage)) : null;
  const typ = e.kat === 'sport' ? (e.seltenheit || 'Sportkarte') : e.kat === 'karten' ? (INV_UNTER.find(u => u.k === e.unter) || {}).n : (e.typ || (INV_KATS.find(k => k.k === e.kat) || {}).n);
  return `<div class="eintrag ohne-av inv-zeile klickbar ${e.bundleNein && e.bereich === 'gewerblich' ? 'inv-rot' : ''}" ${e.artikelId ? `data-artikel="${esc(e.artikelId)}"` : `data-inv="${esc(e.id)}"`}>
    <div class="haupt">${esc(e.name)}</div>
    <div class="rechts">${e.preis === null && e.ek === null ? '<span class="chip gelb">kein Preis</span>' : eur(r2(wert))}</div>
    <div class="unter">
      <span class="flagge" title="${esc(e.sprache)}">${invFlagge(e.sprache)}</span>
      ${e.set && e.set !== e.name ? `<span>${esc(e.set)}</span>` : ''}${e.code ? `<span class="mono">${esc(e.code)}</span>` : ''}
      ${typ ? `<span class="leise">${esc(typ)}</span>` : ''}
    </div>
    <div class="unter inv-zahlen">
      <b>${e.anzahl.toLocaleString('de-DE')} ×</b>
      ${e.preis !== null ? `<span>${eur(e.preis)}/Stk</span>` : '<span class="chip gelb">Marktwert fehlt</span>'}
      ${e.ek !== null ? `<span>EK ${eur(e.ek)}/Stk</span>` : ''}
      ${e.boxen.length ? e.boxen.map(b => `<span class="chip">Box ${esc(b)}</span>`).join('') : ''}
      ${stufe && stufe.st !== 'gut' ? `<span class="alter ${stufe.st}">⚠ ${e.tage} T.</span>` : (e.tage !== null && e.quelle === 'buch' ? `<span class="leise">${e.tage} T.</span>` : '')}
      ${e.bundleNein && e.bereich === 'gewerblich' ? '<span class="chip rot">nicht ins Bundle</span>' : ''}
      ${e.abgezogen ? `<span class="leise" title="Diese Menge steht in der privaten Sammlung">−${e.abgezogen} privat</span>` : ''}
      ${e.artikelId ? `<span class="leise mono">${esc(e.artikelId)}</span>` : ''}
    </div></div>`;
}

// Privat: Stand, Veränderung, Verlauf und Link zur kompletten Liste
function invPrivatKopf() {
  const d = SAM.d; if (!d) return '';
  const V = d.verlauf;
  let delta = '';
  if (V.length >= 2) {
    const a = V[V.length - 2].gesamt, b = V[V.length - 1].gesamt, diff = r2(b - a), pz = a ? diff / a * 100 : null;
    delta = `<span class="${diff > 0 ? 'plus' : diff < 0 ? 'minus' : ''}"><b>${diff > 0 ? '▲ +' : diff < 0 ? '▼ ' : '± '}${eur(diff)}${pz !== null ? ` (${diff > 0 ? '+' : ''}${pz.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %)` : ''}</b></span> <span class="leise">seit ${samDatum(V[V.length - 2].datum)}</span>`;
  }
  return `<div class="karte inv-privat">
    <div class="karte-kopf"><h3>💎 Sammlung gesamt ${eur(d.gesamt)}</h3><span class="leise klein">Stand ${samDatum(d.stand)}</span></div>
    ${delta ? `<div class="klein">${delta}</div>` : ''}
    ${V.length >= 2 ? samLinie(V) : ''}
    ${d.sheetUrl ? '<div class="knopfleiste" style="margin-top:8px"><button class="knopf zwei klein" id="samListe">Komplette Liste öffnen ↗</button></div>' : ''}
  </div>`;
}


// ---------- Ändern / Löschen / Hinzufügen ----------
// Seit v21 (Masterliste in der Google-Tabelle): Änderungen gehen direkt über die API (bestandAendern/bestandMehrere).
// Nur wenn die Tabelle noch die alte Bereitstellung hat, bleibt der Weg über eine vorausgefüllte Claude-Nachricht.
const INV_BLATT = (bereich, kat) => (bereich === 'gewerblich' ? 'Gewerblich ' : 'Privat ') + (kat === 'karten' || kat === 'sport' ? 'Karten' : 'Sealed');
const invDirekt = e => SAM.quelle === 'tabelle' && e.zeilen && e.zeilen.length;
function invAnClaude(text) {
  const q = 'Reselling-Buch – Bestand ändern:\n' + text + '\n\nBitte in der Masterliste (Google-Tabelle) eintragen.';
  window.open('https://claude.ai/new?q=' + encodeURIComponent(q), '_blank', 'noopener');
  dialogZu();
  toast('Claude ist geöffnet – Nachricht nur noch absenden');
}
async function invSpeichern(aenderungen, meldung) {
  try {
    document.body.style.cursor = 'progress';
    await api('bestandMehrere', { aenderungen });
    dialogZu(); toast(meldung);
    SAM.status = 'leer'; INV_CACHE = null; await samLaden();
  } catch (err) { toast('Fehler: ' + err.message); }
  finally { document.body.style.cursor = ''; }
}
const invBeschreibung = e => '„' + e.name + '“' + [e.set && e.set !== e.name ? e.set : '', e.code, e.sprache, e.typ].filter(Boolean).map(x => ' · ' + x).join('');
const invZahlText = v => { const n = invZahl(String(v || '').replace(/\./g, '').replace(',', '.')); return n === null ? null : n; };
const invHeute = () => new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const invKomma = v => v === null || v === undefined ? '' : String(v).replace('.', ',');

function invAendernDialog(e) {
  const mehrere = (e.zeilen || []).length > 1;
  dialog(`${e.bild && /^https:/.test(e.bild) ? `<img class="karten-bild" src="${esc(e.bild)}" alt="${esc(e.name)}" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<h2 style="margin-top:0">${esc(e.name)}</h2>
    <div class="klein leise">${esc(invBeschreibung(e))}<br>Masterliste: ${esc(e.zeilen && e.zeilen[0] ? e.zeilen[0].blatt : INV_BLATT(e.bereich, e.kat))}${e.zeilen && e.zeilen.length ? ' · ' + e.zeilen.map(z => esc(z.id)).join(', ') : ''}</div>
    ${mehrere ? `<div class="klein" style="margin-top:8px"><b>Anzahl je Box</b></div>${e.zeilen.map((z, i) => `<div class="reihe"><div><label>${z.box ? 'Box ' + esc(z.box) : esc(z.id)}</label><input class="iAnzBox" data-i="${i}" inputmode="numeric" value="${z.anzahl}"></div></div>`).join('')}`
      : `<div class="reihe"><div><label>Anzahl</label><input id="iAnz" inputmode="numeric" value="${e.anzahl}"></div></div>`}
    <div class="reihe"><div><label>Marktpreis/Stk €</label><input id="iPreis" inputmode="decimal" value="${invKomma(e.preis)}"></div>
      <div><label>EK/Stk €</label><input id="iEk" inputmode="decimal" value="${invKomma(e.ek)}"></div></div>
    <div class="reihe"><div><label>Bereich</label><select id="iBer"><option ${e.bereich === 'privat' ? 'selected' : ''}>privat</option><option ${e.bereich === 'gewerblich' ? 'selected' : ''}>gewerblich</option></select></div></div>
    <label>Notiz</label><input id="iNotiz" value="${esc(e.notiz || '')}" placeholder="z. B. Preis laut eBay …">
    <div class="knopfleiste"><button class="knopf" id="iOk">Speichern</button><button class="knopf zwei" id="iWeg">🗑️ Löschen</button><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`,
  box => {
    $('#iOk', box).onclick = () => {
      const pr = invZahlText($('#iPreis', box).value), ek = invZahlText($('#iEk', box).value), ber = $('#iBer', box).value, notiz = $('#iNotiz', box).value.trim();
      if (!invDirekt(e)) {
        invAnClaude('ÄNDERN: ' + invBeschreibung(e) + ' – Marktpreis ' + (pr === null ? 'leer' : eur(pr)) + ', EK ' + (ek === null ? 'leer' : eur(ek)) + ', Bereich ' + ber + (notiz ? ', Notiz: ' + notiz : ''));
        return;
      }
      const anz = mehrere ? [...box.querySelectorAll('.iAnzBox')].map(i => invZahlText(i.value)) : [invZahlText($('#iAnz', box).value)];
      const a = e.zeilen.map((z, i) => {
        // nur geänderte Felder schreiben (sonst würden z. B. unterschiedliche EKs je Box überschrieben)
        const felder = {};
        if (anz[i] !== null && anz[i] !== z.anzahl) felder['Anzahl'] = anz[i];
        if (pr !== e.preis) { felder['Marktpreis/Stk'] = pr === null ? '' : pr; felder['Preis-Stand'] = invHeute(); }
        if (ek !== e.ek) felder['EK/Stk'] = ek === null ? '' : ek;
        if (notiz !== (e.notiz || '')) felder['Notiz'] = notiz;
        return ber !== e.bereich ? { blatt: z.blatt, id: z.id, verschiebenNach: INV_BLATT(ber, e.kat), felder } : { blatt: z.blatt, id: z.id, felder };
      });
      const echt = a.filter(x => x.verschiebenNach || Object.keys(x.felder).length);
      if (!echt.length) { toast('Nichts geändert'); return; }
      invSpeichern(echt, ber !== e.bereich ? 'Gespeichert und nach ' + ber + ' verschoben' : 'Gespeichert');
    };
    $('#iWeg', box).onclick = () => {
      if (!invDirekt(e)) { invAnClaude('LÖSCHEN: ' + invBeschreibung(e) + ' (' + e.anzahl + ' Stk)'); return; }
      if (!confirm('„' + e.name + '“ (' + e.anzahl + ' Stk' + (mehrere ? ', ' + e.zeilen.length + ' Zeilen' : '') + ') aus der Masterliste löschen?')) return;
      invSpeichern(e.zeilen.map(z => ({ blatt: z.blatt, id: z.id, loeschen: true })), 'Gelöscht');
    };
  });
}

function invNeuDialog(bereich) {
  dialog(`<h2 style="margin-top:0">Hinzufügen</h2>
    <div class="reihe"><div><label>Art</label><select id="nArt"><option value="karten">Einzelkarte</option><option value="sport">Sportkarte (Topps, Panini …)</option><option value="sealed">Sealed (Display, Box, Booster …)</option></select></div>
      <div><label>Bereich</label><select id="nBer"><option ${bereich === 'privat' ? 'selected' : ''}>privat</option><option ${bereich === 'gewerblich' ? 'selected' : ''}>gewerblich</option></select></div></div>
    <label>Name / Produkt</label><input id="nName" placeholder="z. B. Glurak-ex (SAR) oder Fatale Flammen">
    <div class="reihe"><div><label>Set / Kategorie</label><input id="nSet" placeholder="z. B. 151 (SV2a) oder Display 36er"></div>
      <div><label>Kartennummer</label><input id="nNr" placeholder="nur bei Karten"></div></div>
    <div class="reihe"><div><label>Sprache</label><select id="nSpr">${Object.keys(INV_SPRACHEN).map(s => `<option>${s}</option>`).join('')}</select></div>
      <div><label>Zustand</label><input id="nZust" value="Near Mint" placeholder="Near Mint, PSA 10 …"></div></div>
    <div class="reihe"><div><label>Anzahl</label><input id="nAnz" inputmode="numeric" value="1"></div>
      <div><label>Box / Lagerort</label><input id="nBox" placeholder="z. B. A"></div></div>
    <div class="reihe"><div><label>EK/Stk € (optional)</label><input id="nEk" inputmode="decimal"></div>
      <div><label>Marktpreis/Stk € (optional)</label><input id="nPreis" inputmode="decimal"></div></div>
    <p class="klein leise">Ohne Marktpreis: „Preise checken“ bei Claude ergänzt ihn. Gewerbliche Ware mit Rechnung trägst du weiter über <b>Einkauf</b> ein.</p>
    <div class="knopfleiste"><button class="knopf" id="nOk">Hinzufügen</button><button class="knopf zwei" onclick="dialogZu()">Abbrechen</button></div>`,
  box => {
    $('#nOk', box).onclick = () => {
      const v = id => $(id, box).value.trim(), name = v('#nName');
      if (!name) { toast('Name fehlt'); return; }
      const sport = v('#nArt') === 'sport', karte = sport || v('#nArt') === 'karten', pr = invZahlText(v('#nPreis')), ek = invZahlText(v('#nEk')), anz = invZahlText(v('#nAnz')) || 1, ber = v('#nBer');
      const neu = karte ? { 'Karte': name, 'Set': v('#nSet'), 'Nummer': v('#nNr'), 'Sprache': v('#nSpr'), 'Zustand': v('#nZust'), 'Seltenheit': sport && !invIstSport(v('#nSet')) ? 'Sportkarte' : '', 'Anzahl': anz, 'Box': v('#nBox'),
        'EK/Stk': ek === null ? '' : ek, 'Marktpreis/Stk': pr === null ? '' : pr, 'eBay-Status': ber === 'gewerblich' ? 'nicht gelistet' : '', 'Erfasst am': invHeute(),
        'Preis-Stand': pr === null ? '' : invHeute() }
        : { 'Produkt': name, 'Kategorie': v('#nSet'), 'Sprache': v('#nSpr'), 'Anzahl': anz, 'EK/Stk': ek === null ? '' : ek, 'Marktpreis/Stk': pr === null ? '' : pr };
      if (SAM.quelle !== 'tabelle') { invAnClaude('HINZUFÜGEN (' + INV_BLATT(ber, karte ? 'karten' : 'sealed') + '): ' + JSON.stringify(neu)); return; }
      invSpeichern([{ blatt: INV_BLATT(ber, karte ? 'karten' : 'sealed'), neu }], 'Hinzugefügt');
    };
  });
}
window.invNeuDialog = invNeuDialog;
