/* Reselling-Buch – Stornos: eBay und Cardmarket melden „Storniert“/„Erstattet“ über den normalen Abruf. Hier wird danach aufgeräumt:
 * Ware zurück in den Bestand, Rechnung per Stornorechnung aufgehoben, Verkauf deutlich markiert. Läuft nach jedem Laden.
 * Speicher: SB:<Verkauf-ID> = zurueck (Ware wieder im Bestand) | weg (Ware nicht zurückbekommen). Wird vor app.js geladen.
 */
'use strict';
const istStorniert = v => v.status === 'Storniert', istErstattet = v => v.status === 'Erstattet';
const stornoZ = id => S.d.Z.filter(z => z.verkaufId === id && z.menge > 0);
// Erstattet heißt oft: schon verschickt. Ob die Ware zurückkam, weiß nur Lukas.
const wareOffen = v => istErstattet(v) && stornoZ(v.id).length > 0 && !ST.d['SB:' + v.id];

// Ware eines Verkaufs wieder einbuchen. Erst merken, dann buchen, damit nie doppelt gebucht wird.
async function wareZurueck(v) {
  const Z = stornoZ(v.id); if (!Z.length || ST.d['SB:' + v.id]) return 0;
  const k = 'SB:' + v.id, master = Z.filter(z => /^G[KS]-/.test(z.artikelId)); let liste = null;
  if (master.length) liste = (await api('bestandListe')).daten;
  if (!await steuerSpeichern({ [k]: 'zurueck' })) throw new Error('nicht gespeichert');
  try {
    if (master.length) {
      const a = [];
      master.forEach(z => Object.keys(liste.blaetter).forEach(blatt => {
        const b = liste.blaetter[blatt], i = n => b.spalten.indexOf(n), r = b.zeilen.find(y => String(y[i('ID')]) === z.artikelId); if (!r) return;
        const da = a.find(y => y.id === z.artikelId); if (da) { da.felder['Anzahl'] += z.menge; return; }
        const felder = { 'Anzahl': (Number(r[i('Anzahl')]) || 0) + z.menge }; if (r[i('eBay-Status')] === 'verkauft') felder['eBay-Status'] = 'nicht gelistet';
        a.push({ blatt, id: z.artikelId, felder });
      }));
      if (new Set(master.map(z => z.artikelId)).size !== a.length) throw new Error('Artikel steht nicht mehr in der Liste');
      await api('bestandMehrere', { aenderungen: a });
    }
  } catch (e) { await steuerSpeichern({ [k]: '' }); throw e; }
  await api('zuordnungLoeschen', { verkaufId: v.id });
  return Z.reduce((s, z) => s + z.menge, 0);
}

let STORNO_LAEUFT = false;
async function stornoPflegen() {
  if (STORNO_LAEUFT || !S.d || ST.lokal) return;
  STORNO_LAEUFT = true; let ware = 0, re = 0, fehler = ''; const betroffen = new Set();
  try {
    for (const v of S.d.V.filter(x => istStorniert(x) && stornoZ(x.id).length && !ST.d['SB:' + x.id])) { try { stornoZ(v.id).forEach(z => betroffen.add(z.artikelId)); ware += await wareZurueck(v); } catch (e) { fehler = e.message; } }
    // Schon ausgestellte Rechnung zu storniertem oder nachträglich erstattetem Verkauf: Stornorechnung (bei Teilerstattung folgt automatisch eine neue)
    for (const x of reDaten().L.slice()) {
      if (x.ref === 'F' || x.ref.startsWith('S:') || reDaten().storno[x.nr]) continue;
      const d = reDok(x); if (!d || !d.fest || !reVeraltet(d)) continue;
      try { await reStornieren(x.nr); re++; } catch (e) { fehler = e.message; }
    }
    if (ware) {
      const j = (await api('daten')).daten; S.d = aufbereiten(j);
      // „Verkauft“ zurücksetzen, wenn wieder etwas da ist
      for (const b of S.d.B.filter(b => betroffen.has(b.id) && b.rest > 0 && b.status === 'Verkauft')) await api('artikelAendern', { artikelId: b.id,
        felder: { produkt: b.produkt, suchbegriff: b.suchbegriff, status: 'Auf Lager', lagerort: b.lagerort, notiz: b.notiz, marktwert: b.marktwert === null ? '' : b.marktwert } });
      S.d = aufbereiten((await api('daten')).daten); steuerAnwenden(); INV_CACHE = null; SAM.status = 'leer'; samLaden();
    }
    if (ware || re) { zeichnen(); toast(['Storno verarbeitet', ware ? ware + ' Stück zurück im Bestand' : '', re ? re + (re === 1 ? ' Stornorechnung' : ' Stornorechnungen') : ''].filter(Boolean).join(' · ')); }
    if (fehler) toast('Storno nicht vollständig: ' + fehler);
  } catch (e) { toast('Storno: ' + e.message); }
  finally { STORNO_LAEUFT = false; }
}

// Hinweis im Verkauf
function stornoHinweis(v) {
  if (!istStorniert(v) && !/rstattet/.test(v.status)) return '';
  const sb = ST.d['SB:' + v.id], L = reDaten().L.filter(x => x.ref === v.id), st = L.map(x => reDaten().storno[x.nr]).filter(Boolean);
  const teil = [istStorniert(v) ? 'Zählt nicht zu Umsatz, Gewinn und Steuer.' : v.erstattet ? eur(v.erstattet) + ' gingen an den Käufer zurück.' : '',
    sb === 'zurueck' ? 'Ware ist wieder im Bestand.' : sb === 'weg' ? 'Ware kam nicht zurück.' : '', st.length ? 'Stornorechnung: ' + st.join(', ') + '.' : L.length && istStorniert(v) ? 'Rechnung ' + L[0].nr + ' gilt nicht.' : ''];
  return `<div class="hinweis klein"><b>${esc(v.status)} bei ${esc(v.plattform)}.</b> ${esc(teil.filter(Boolean).join(' '))}
    ${wareOffen(v) ? `<div style="margin-top:8px">Kam die Ware zurück? <button class="chip" onclick="wareEntscheiden('${esc(v.id)}',true)">Ja, in den Bestand</button> <button class="chip" onclick="wareEntscheiden('${esc(v.id)}',false)">Nein</button></div>` : ''}</div>`;
}
async function wareEntscheiden(id, ja) {
  const v = S.d.V.find(x => x.id === id); dialogZu();
  try {
    if (!ja) { if (await steuerSpeichern({ ['SB:' + id]: 'weg' }, 'Gespeichert')) zeichnen(); return; }
    const n = await wareZurueck(v); await laden(); SAM.status = 'leer'; INV_CACHE = null; samLaden(); toast(n + ' Stück zurück im Bestand');
  } catch (e) { toast('Fehler: ' + e.message); }
}
window.wareEntscheiden = wareEntscheiden;
function wareOffenListe() {
  const L = S.d.V.filter(wareOffen);
  postenDialog('Erstattet: Ware zurück?', String(L.length), L.map(v => postenVerkauf(v, v.erstattet)), '<p class="klein leise">Antippen und entscheiden, ob die Ware wieder in den Bestand geht.</p>');
}
window.wareOffenListe = wareOffenListe;
