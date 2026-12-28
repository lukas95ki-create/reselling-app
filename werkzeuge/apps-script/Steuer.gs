// ---------- Steuer (v22): einfacher Speicher für die App, Reiter „Steuer“ ----------
// Schlüssel → Wert (Text). E:<Beleg-Nr> Herkunft Einkauf (r/p/i) · A:<Artikel-ID> Herkunft Artikel · X:<Ausgabe-Nr> r/n ·
// V:<Verkauf-ID> 19/25a (von Hand) · P:<Schlüssel> Einkauf aus Mail (JSON, wartet auf Lukas) oder ja/nein · cfg:… · weg:<Jahr>
const B_STEUER = 'Steuer';
function steuerBlatt_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(B_STEUER);
  if (!sh) {
    sh = ss.insertSheet(B_STEUER, ss.getNumSheets());
    sh.getRange('A:B').setNumberFormat('@');
    sh.getRange(1, 1, 1, 3).setValues([['Schlüssel', 'Wert', 'Geändert']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function steuerListe_() {
  const sh = steuerBlatt_(), n = sh.getLastRow() - 1, out = {};
  if (n > 0) sh.getRange(2, 1, n, 2).getValues().forEach(z => { if (z[0] !== '') out[String(z[0])] = String(z[1]); });
  return out;
}
/** d.eintraege = {Schlüssel: Wert}; leerer Wert löscht den Eintrag */
function steuerSetzen_(d) {
  const sh = steuerBlatt_(), e = (d && d.eintraege) || {};
  const n = sh.getLastRow() - 1;
  const ids = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(z => String(z[0])) : [];
  const weg = [];
  Object.keys(e).forEach(k => {
    const w = e[k] === null || e[k] === undefined ? '' : String(e[k]);
    let i = ids.indexOf(k);
    if (w === '') { if (i >= 0) weg.push(i + 2); return; }
    if (i < 0) { ids.push(k); i = ids.length - 1; }
    const r = sh.getRange(i + 2, 1, 1, 3);
    r.setNumberFormats([['@', '@', 'dd.mm.yyyy hh:mm']]);
    r.setValues([[k, w, new Date()]]);
  });
  weg.sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
  SpreadsheetApp.flush();
  return steuerListe_();
}
