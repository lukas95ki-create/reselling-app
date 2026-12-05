/**
 * Bestand – Masterliste (Gewerblich/Privat × Karten/Sealed) in dieser Google-Tabelle.
 * Kopie im Repo reselling-app (werkzeuge/apps-script/Bestand.gs). Wird im Apps-Script-Projekt
 * „Verkaufsübersicht“ als eigene Datei eingefügt und über api_ (Buchhaltung) aufgerufen:
 *   bestandListe   → alle vier Reiter + Übersicht lesen
 *   bestandAendern → eine Änderung {blatt, id, felder} | {blatt, neu:{…}} | {blatt, id, loeschen:true}
 *   bestandMehrere → {aenderungen:[…]} mehrere Änderungen auf einmal (Erfassen, Preis-Update)
 */
const BS_KARTEN = ['ID', 'Karte', 'Set', 'Set-Code', 'Nummer', 'Sprache', 'Zustand', 'Seltenheit', 'Anzahl', 'Box', 'EK/Stk',
  'Marktpreis/Stk', 'Marktwert', 'Bundle-Check', 'eBay-Status', 'Notiz', 'Bild (Link)', 'SKU', 'Erfasst am', 'Preis-Stand',
  'Details', 'Kartencode', 'Cardmarket-Pfad', 'Sprach-ID'];
const BS_SEALED = ['ID', 'Produkt', 'Kategorie', 'Sprache', 'Anzahl', 'EK/Stk', 'Marktpreis/Stk', 'Marktwert', 'EK gesamt',
  'eBay-Status', 'Notiz', 'Cardmarket-Pfad', 'Sprach-ID'];
const BS_BLAETTER = {
  'Gewerblich Karten': { spalten: BS_KARTEN, praefix: 'GK', bereich: 'gewerblich', art: 'karten' },
  'Gewerblich Sealed': { spalten: BS_SEALED, praefix: 'GS', bereich: 'gewerblich', art: 'sealed' },
  'Privat Karten': { spalten: BS_KARTEN, praefix: 'PK', bereich: 'privat', art: 'karten' },
  'Privat Sealed': { spalten: BS_SEALED, praefix: 'PS', bereich: 'privat', art: 'sealed' }
};
const BS_FORMELN = { 'Marktwert': 'menge*preis', 'Bundle-Check': 'bundle', 'EK gesamt': 'menge*ek' };
const BS_EURO = ['EK/Stk', 'Marktpreis/Stk', 'Marktwert', 'EK gesamt'];
const BS_UEBERSICHT = 'Bestand-Übersicht', BS_VERLAUF = 'Bestand-Verlauf';

function bsBlatt_(name) {
  if (!BS_BLAETTER[name]) throw new Error('Unbekanntes Blatt: ' + name);
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Blatt fehlt: ' + name + ' (bestandEinrichten ausführen)');
  return sh;
}
function bsSpalte_(spalten, name) { const i = spalten.indexOf(name); if (i < 0) throw new Error('Unbekannte Spalte: ' + name); return i; }
function bsBuchstabe_(i) { let s = '', n = i + 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

// Formeln einer Zeile (r = Zeilennummer). Trennzeichen ';' – die Tabelle hat deutsches Gebietsschema.
function bsFormeln_(sp, r) {
  const L = n => bsBuchstabe_(bsSpalte_(sp, n)) + r, out = {};
  if (sp.indexOf('Marktwert') >= 0) out['Marktwert'] = '=IF(' + L('Marktpreis/Stk') + '="";"";' + L('Anzahl') + '*' + L('Marktpreis/Stk') + ')';
  if (sp.indexOf('Bundle-Check') >= 0) out['Bundle-Check'] = '=IF(' + L('Marktpreis/Stk') + '="";"";IF(' + L('Marktpreis/Stk') + '>1/2;"NICHT ins Bundle";"ok"))';
  if (sp.indexOf('EK gesamt') >= 0) out['EK gesamt'] = '=IF(' + L('EK/Stk') + '="";"";' + L('Anzahl') + '*' + L('EK/Stk') + ')';
  return out;
}
function bsZeileSchreiben_(sh, sp, r, werte) {
  const f = bsFormeln_(sp, r);
  const zeile = sp.map(n => (n in f) ? f[n] : (werte[n] === undefined || werte[n] === null ? '' : werte[n]));
  sh.getRange(r, 1, 1, sp.length).setValues([zeile]);
}

/** Einmalig: Reiter anlegen und mit Daten füllen. daten = {Blattname: [[Kopf…], [Zeile…], …]} */
function bestandEinrichten(daten) {
  const ss = SpreadsheetApp.getActive();
  Object.keys(BS_BLAETTER).forEach(name => {
    const sp = BS_BLAETTER[name].spalten;
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const rows = (daten && daten[name]) ? daten[name] : [sp];
    const kopf = rows[0];
    if (JSON.stringify(kopf) !== JSON.stringify(sp)) throw new Error('Kopfzeile passt nicht: ' + name);
    if (sh.getLastRow() > 1) throw new Error('Blatt ist nicht leer: ' + name + ' – nichts überschrieben.');
    sh.getRange(1, 1, 1, sp.length).setValues([sp]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#1f3864');
    const werte = rows.slice(1).map((z, k) => {
      const f = bsFormeln_(sp, k + 2);
      return sp.map((n, i) => (n in f) ? f[n] : (z[i] === null || z[i] === undefined ? '' : z[i]));
    });
    if (werte.length) {
      const nr = sp.indexOf('Nummer'); if (nr >= 0) sh.getRange(2, nr + 1, werte.length, 1).setNumberFormat('@');
      sh.getRange(2, 1, werte.length, sp.length).setValues(werte);
    }
    BS_EURO.forEach(n => { const i = sp.indexOf(n); if (i >= 0) sh.getRange(2, i + 1, Math.max(werte.length, 1) + 500, 1).setNumberFormat('#,##0.00 "€"'); });
    sh.setFrozenRows(1); sh.setFrozenColumns(2);
    if (sh.getFilter()) sh.getFilter().remove();
    sh.getRange(1, 1, Math.max(2, werte.length + 1), sp.length).createFilter();
  });
  // Übersicht
  let u = ss.getSheetByName(BS_UEBERSICHT); if (!u) u = ss.insertSheet(BS_UEBERSICHT, 0);
  const s = (b, c) => "=SUM('" + b + "'!" + c + '2:' + c + ')';
  const zeilen = [['Masterliste TCG', ''], ['Bestand gesamt', '=B3+B4'], ['Gewerblich', '=B6+B7'], ['Privat', '=B8+B9'], ['', ''],
    ['Gewerblich Karten', s('Gewerblich Karten', 'M')], ['Gewerblich Sealed', s('Gewerblich Sealed', 'H')],
    ['Privat Karten', s('Privat Karten', 'M')], ['Privat Sealed', s('Privat Sealed', 'H')], ['', ''],
    ['Stück gewerblich', "=SUM('Gewerblich Karten'!I2:I)+SUM('Gewerblich Sealed'!E2:E)"],
    ['Stück privat', "=SUM('Privat Karten'!I2:I)+SUM('Privat Sealed'!E2:E)"], ['', ''],
    ['Preise: Cardmarket, private DE-Verkäufer, passende Sprache, min. NM, Median der 5 günstigsten', '']];
  u.getRange(1, 1, zeilen.length, 2).setValues(zeilen);
  u.getRange('B2:B9').setNumberFormat('#,##0.00 "€"');
  u.getRange('A1').setFontSize(14).setFontWeight('bold'); u.getRange('A2:B4').setFontWeight('bold');
  let v = ss.getSheetByName(BS_VERLAUF); if (!v) v = ss.insertSheet(BS_VERLAUF);
  if (v.getLastRow() === 0) v.getRange(1, 1, 1, 8).setValues([['Datum', 'Gewerblich', 'Privat', 'Gesamt', 'Gewerblich Karten', 'Gewerblich Sealed', 'Privat Karten', 'Privat Sealed']]).setFontWeight('bold');
  bestandVerlaufHeute_();
  return { ok: true };
}

/** Lesen: alle vier Reiter + Summen */
function bestandListe_() {
  const out = { blaetter: {}, stand: Utilities.formatDate(new Date(), 'Europe/Berlin', "yyyy-MM-dd'T'HH:mm:ss") };
  Object.keys(BS_BLAETTER).forEach(name => {
    const sh = bsBlatt_(name), sp = BS_BLAETTER[name].spalten, n = sh.getLastRow() - 1;
    const werte = n > 0 ? sh.getRange(2, 1, n, sp.length).getValues() : [];
    out.blaetter[name] = { spalten: sp, bereich: BS_BLAETTER[name].bereich, art: BS_BLAETTER[name].art,
      zeilen: werte.filter(z => z[0] !== '').map(z => z.map(x => x instanceof Date ? Utilities.formatDate(x, 'Europe/Berlin', 'dd.MM.yyyy') : x)) };
  });
  const v = SpreadsheetApp.getActive().getSheetByName(BS_VERLAUF);
  out.verlauf = v && v.getLastRow() > 1 ? v.getRange(2, 1, v.getLastRow() - 1, 8).getValues()
    .map(z => ({ datum: z[0] instanceof Date ? Utilities.formatDate(z[0], 'Europe/Berlin', 'yyyy-MM-dd') : String(z[0]), gewerblich: z[1], privat: z[2], gesamt: z[3] })) : [];
  return out;
}

/** Eine Änderung. Gibt {id, aktion} zurück. */
function bestandAendern_(d) {
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try { const r = bsAendern_(d); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}
function bestandMehrere_(d) {
  const lock = LockService.getDocumentLock(); lock.waitLock(30000);
  try {
    const liste = (d && d.aenderungen) || [];
    // Löschen zuletzt und von unten nach oben, damit Zeilennummern stimmen
    const erg = liste.filter(a => !a.loeschen).map(bsAendern_).concat(liste.filter(a => a.loeschen).map(bsAendern_));
    SpreadsheetApp.flush(); bestandVerlaufHeute_();
    return { ergebnisse: erg };
  } finally { lock.releaseLock(); }
}
function bsAendern_(d) {
  if (!d || !d.blatt) throw new Error('Blatt fehlt');
  const sh = bsBlatt_(d.blatt), cfg = BS_BLAETTER[d.blatt], sp = cfg.spalten;
  const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(z => String(z[0])) : [];
  if (d.neu) {
    const w = Object.assign({}, d.neu);
    w['ID'] = bsNeueId_(cfg.praefix, ids);
    const r = ids.length + 2;
    if (sp.indexOf('Nummer') >= 0) sh.getRange(r, sp.indexOf('Nummer') + 1).setNumberFormat('@');
    bsZeileSchreiben_(sh, sp, r, w);
    return { id: w['ID'], aktion: 'neu' };
  }
  const i = ids.indexOf(String(d.id));
  if (i < 0) throw new Error('ID nicht gefunden: ' + d.id + ' in ' + d.blatt);
  const r = i + 2;
  if (d.loeschen) { sh.deleteRow(r); return { id: d.id, aktion: 'geloescht' }; }
  if (d.verschiebenNach) {   // z. B. von Privat nach Gewerblich
    const alt = sh.getRange(r, 1, 1, sp.length).getValues()[0], w = {};
    sp.forEach((n, k) => { if (!(n in BS_FORMELN)) w[n] = alt[k]; });
    Object.assign(w, d.felder || {}); delete w['ID'];
    const neu = bsAendern_({ blatt: d.verschiebenNach, neu: w });
    sh.deleteRow(r);
    return { id: d.id, aktion: 'verschoben', neueId: neu.id };
  }
  const felder = d.felder || {};
  Object.keys(felder).forEach(n => {
    if (n === 'ID' || n in BS_FORMELN) return;
    sh.getRange(r, bsSpalte_(sp, n) + 1).setValue(felder[n] === null ? '' : felder[n]);
  });
  return { id: d.id, aktion: 'geaendert' };
}
function bsNeueId_(praefix, ids) {
  const max = ids.reduce((m, x) => { const z = x.indexOf(praefix + '-') === 0 ? parseInt(x.slice(praefix.length + 1), 10) : 0; return z > m ? z : m; }, 0);
  return praefix + '-' + ('000' + (max + 1)).slice(-4);
}

/** Verlauf: eine Zeile pro Tag (heute anlegen oder aktualisieren) */
function bestandVerlaufHeute_() {
  const ss = SpreadsheetApp.getActive(), u = ss.getSheetByName(BS_UEBERSICHT), v = ss.getSheetByName(BS_VERLAUF);
  if (!u || !v) return;
  SpreadsheetApp.flush();
  const w = u.getRange('B2:B9').getValues().map(z => z[0]);
  const heute = Utilities.formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd');
  const n = v.getLastRow();
  let r = n + 1;
  if (n > 1) { const d = v.getRange(n, 1).getValue(); const s = d instanceof Date ? Utilities.formatDate(d, 'Europe/Berlin', 'yyyy-MM-dd') : String(d); if (s === heute) r = n; }
  v.getRange(r, 1, 1, 8).setValues([[heute, w[1], w[2], w[0], w[4], w[5], w[6], w[7]]]);
  v.getRange(r, 2, 1, 7).setNumberFormat('#,##0.00 "€"');
}

/** Formel-Spalten aller vier Reiter neu schreiben (z. B. nach Formel-Änderung) */
function bestandFormelnNeu() {
  Object.keys(BS_BLAETTER).forEach(name => {
    const sh = bsBlatt_(name), sp = BS_BLAETTER[name].spalten, n = sh.getLastRow() - 1;
    if (n < 1) return;
    Object.keys(BS_FORMELN).forEach(f => {
      const i = sp.indexOf(f); if (i < 0) return;
      const werte = []; for (let r = 2; r <= n + 1; r++) werte.push([bsFormeln_(sp, r)[f]]);
      sh.getRange(2, i + 1, n, 1).setFormulas(werte);
    });
  });
  SpreadsheetApp.flush(); bestandVerlaufHeute_();
}

/**
 * Einkaufs-Artikel (Reiter „Bestand“, Artikel-ID E-…) teilweise aus dem gewerblichen Bestand nehmen.
 * d = {artikelId, anzahl, status ('Privat'), notiz}. Die Zeile wird geteilt: Original behält Menge − anzahl,
 * eine neue Zeile (ID <alt>-T1, -T2 …) bekommt anzahl mit dem neuen Status. EK je Stück bleibt gleich.
 * Ganze Zeile (anzahl = Rest und nichts verkauft) → nur Status/Notiz ändern.
 */
function artikelTeilen_(d, quelle) {
  const b = SpreadsheetApp.getActive().getSheetByName(B_BESTAND);
  const n = b.getLastRow() - 1;
  const ids = b.getRange(2, 1, Math.max(1, n), 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(d.artikelId));
  if (i < 0) throw new Error('Artikel nicht gefunden: ' + d.artikelId);
  const r = i + 2, anzahl = Number(d.anzahl) || 0;
  const zeile = b.getRange(r, 1, 1, 16).getValues()[0];
  const menge = Number(zeile[7]) || 0, verkauft = Number(zeile[10]) || 0, rest = menge - verkauft;
  if (anzahl < 1 || anzahl > rest) throw new Error('Anzahl muss zwischen 1 und ' + rest + ' liegen');
  const status = d.status || 'Privat', notiz = d.notiz || '';
  const notizNeu = (zeile[14] ? zeile[14] + ' · ' : '') + notiz;
  if (anzahl === menge && verkauft === 0) {
    b.getRange(r, 13).setValue(status); if (notiz) b.getRange(r, 15).setValue(notizNeu);
    protokoll_(quelle, 'Artikel aus Bestand', d.artikelId + ' komplett → ' + status);
    ekAktualisieren_();
    return { artikelId: d.artikelId, neu: null };
  }
  let k = 1; while (ids.indexOf(d.artikelId + '-T' + k) >= 0) k++;
  const neuId = d.artikelId + '-T' + k, ziel = b.getLastRow() + 1;
  b.getRange(r, 1, 1, 16).copyTo(b.getRange(ziel, 1, 1, 16));   // Formeln (z. B. EK gesamt) wandern mit
  b.getRange(r, 8).setValue(menge - anzahl);
  if (!b.getRange(r, 10).getFormula()) b.getRange(r, 10).setValue((menge - anzahl) * (Number(zeile[8]) || 0));
  b.getRange(ziel, 1).setValue(neuId);
  b.getRange(ziel, 8).setValue(anzahl);
  if (!b.getRange(ziel, 10).getFormula()) b.getRange(ziel, 10).setValue(anzahl * (Number(zeile[8]) || 0));
  if (!b.getRange(ziel, 11).getFormula()) b.getRange(ziel, 11).setValue(0);
  if (!b.getRange(ziel, 12).getFormula()) b.getRange(ziel, 12).setValue(anzahl);
  b.getRange(ziel, 13).setValue(status);
  b.getRange(ziel, 15).setValue(notizNeu);
  protokoll_(quelle, 'Artikel geteilt', d.artikelId + ': ' + anzahl + ' Stk → ' + neuId + ' (' + status + ')');
  ekAktualisieren_();
  return { artikelId: d.artikelId, neu: neuId };
}
