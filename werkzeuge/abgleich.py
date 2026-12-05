#!/usr/bin/env python3
"""Abgleich der Sammlungsliste: Claude-Tabelle  <->  Excel auf dem Laptop  ->  App.

Läuft in der Cloud-Sitzung von Claude (geplante Aufgabe „TCG-Abgleich“ oder auf Zuruf).
Drei-Wege-Abgleich: Jede Seite wird mit ihrem Stand vom letzten Abgleich (stand.json) verglichen.
  - nur in der Tabelle geändert  -> gilt die Tabelle
  - nur in der Excel geändert    -> gilt die Excel
  - an beiden Stellen verschieden geändert -> Konflikt: die Tabelle gilt, steht im Bericht
  - kein stand.json (erster Lauf) -> die Tabelle gilt komplett

Aufruf:
  python3 -I abgleich.py --tabelle tabelle.json --excel "Bestandsliste TCG.xlsx" \
      [--ex "Bestandsliste-Karten.xlsx"] [--stand stand.json] --aus AUSGABE_ORDNER [--heute YYYY-MM-DD]
  --excel weglassen, wenn der Laptop nicht erreichbar ist (dann nur Tabelle -> App).

tabelle.json: Liste der readCells-Ergebnisse (das "value"-Objekt unverändert) für
  Karten A1:N1000, Sealed A1:L1000, Verlauf A1:F1000, Übersicht A1:B10 – plus {"revision": n}.

Ausgabe (im Ordner --aus):
  bericht.md                 – was geändert wurde, Konflikte, Summen
  tabelle_edits.json         – Liste der edits für EIN update der Tabelle (leer = nichts zu tun)
  Bestandsliste TCG.xlsx     – neue Excel (nur wenn sie sich ändern muss)
  sammlung.json              – Daten für die App (unverschlüsselt, nur lokal/Laptop)
  stand.json                 – neuer Stand, wenn Excel geschrieben werden konnte
  stand_excel_nicht_geschrieben.json – neuer Stand, wenn die Excel gesperrt war
  status.json                – Zusammenfassung zum Auswerten
"""
import argparse, copy, datetime as dt, json, os, re, sys

SHEET_URL = 'https://claude.ai/artifact/QtzuWo41koq4KZ5Cvo8xvv'

# Spalten (Buchstabe, Feld). Formel-Spalten stehen nicht drin und werden immer neu geschrieben.
K_SPALTEN = [('A', 'karte'), ('B', 'set'), ('C', 'nummer'), ('D', 'sprache'), ('E', 'zustand'), ('F', 'anzahl'),
             ('G', 'ek_stk'), ('H', 'preis_stk'), ('J', 'grading'), ('K', 'notiz'), ('L', 'pfad'), ('M', 'sprach_id'),
             ('N', 'bereich')]
S_SPALTEN = [('A', 'sprache'), ('B', 'kategorie'), ('C', 'produkt'), ('D', 'anzahl'), ('E', 'ek_stk'),
             ('F', 'preis_stk'), ('I', 'notiz'), ('J', 'pfad'), ('K', 'sprach_id'), ('L', 'bereich')]
K_KEY = ('karte', 'set', 'nummer', 'sprache')
S_KEY = ('sprache', 'kategorie', 'produkt')
ZAHLEN = {'anzahl', 'ek_stk', 'preis_stk', 'sprach_id'}
K_START, S_START = 2, 5          # erste Datenzeile
K_NAME, S_NAME = 'Karten', 'Sealed'


def spalte_idx(b):
    return ord(b) - ord('A')


# ---------- Werte vereinheitlichen ----------
def zelle(v):
    """Zellwert aus readCells oder openpyxl -> einfacher Wert (Formeln -> None)."""
    if isinstance(v, dict):
        if 'formula' in v or 'spilledFrom' in v:
            return None
        if 'number' in v:
            return v['number']
        if 'date' in v:
            return v['date']
        if 'dateTime' in v:
            return v['dateTime'][:10]
        if 'markdown' in v:
            return v['markdown']
        if 'error' in v:
            return None
        return None
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime('%Y-%m-%d')
    if isinstance(v, str):
        if v.startswith('='):
            return None
        if v.startswith("'"):
            v = v[1:]
        v = v.strip()
        return v if v != '' else None
    if isinstance(v, bool):
        return v
    return v


def norm(feld, v):
    if v is None:
        return None
    if feld in ZAHLEN:
        if isinstance(v, str):
            t = v.replace('€', '').replace(' ', '')
            if re.fullmatch(r'-?\d{1,3}(\.\d{3})*(,\d+)?', t) or re.fullmatch(r'-?\d+(,\d+)?', t):
                t = t.replace('.', '').replace(',', '.')
            try:
                return round(float(t), 6)
            except ValueError:
                return v
        return round(float(v), 6)
    if feld == 'nummer' and isinstance(v, (int, float)):
        return str(int(v)) if float(v).is_integer() else str(v)
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip() if not isinstance(v, str) else v.strip()


def zeile_zu_dict(werte, spalten):
    d = {}
    for b, f in spalten:
        i = spalte_idx(b)
        d[f] = norm(f, zelle(werte[i]) if i < len(werte) else None)
    return d


def leer(d, key):
    return all(d.get(k) in (None, '') for k in key)


def schluessel(d, key):
    return '|'.join('' if d.get(k) is None else str(d[k]).casefold() for k in key)


def mit_keys(rows, key):
    """Liste von Zeilen -> Liste (key, zeile); doppelte Keys bekommen #2, #3 …"""
    gesehen, out = {}, []
    for r in rows:
        k = schluessel(r, key)
        gesehen[k] = gesehen.get(k, 0) + 1
        out.append((k if gesehen[k] == 1 else f'{k}#{gesehen[k]}', r))
    return out


# ---------- Einlesen ----------
def tabelle_lesen(pfad):
    daten = json.load(open(pfad, encoding='utf-8'))
    if isinstance(daten, dict) and 'blaetter' in daten:
        bl, rev = daten['blaetter'], daten.get('revision')
    else:
        bl = [x for x in daten if isinstance(x, dict) and 'sheet' in x]
        rev = next((x['revision'] for x in daten if isinstance(x, dict) and 'revision' in x), None)
    blatt = {}
    for b in bl:
        rows = b.get('rows') or {}
        blatt[b['sheet']] = {int(k): v for k, v in rows.items()}
        rev = rev or b.get('revision')
    return blatt, rev


def daten_aus_rows(rows, start, spalten, key):
    out = []
    for nr in sorted(rows):
        if nr < start:
            continue
        d = zeile_zu_dict(rows[nr], spalten)
        haupt = 'karte' if 'karte' in key else 'produkt'
        if leer(d, key) or not d.get(haupt) or (d.get('anzahl') is None and d.get('preis_stk') is None):
            continue
        out.append(d)
    return out


def excel_lesen(pfad):
    import openpyxl
    wb = openpyxl.load_workbook(pfad)
    def rows_von(name):
        ws = wb[name]
        return {r[0].row: [c.value for c in r] for r in ws.iter_rows(min_row=1, max_col=14)}
    return {K_NAME: daten_aus_rows(rows_von(K_NAME), K_START, K_SPALTEN, K_KEY),
            S_NAME: daten_aus_rows(rows_von(S_NAME), S_START, S_SPALTEN, S_KEY)}


def ex_karten_lesen(pfad):
    """EX-Karten (gewerblich) aus Bestandsliste-Karten.xlsx, Blatt "Bestand" – gleiche Felder wie bisher."""
    import openpyxl
    wb = openpyxl.load_workbook(pfad, data_only=True)
    ws = wb['Bestand']
    def z(v):
        if v is None or v == '':
            return None
        if isinstance(v, (int, float)):
            return float(v)
        try:
            return float(str(v).strip().replace('.', '').replace(',', '.')) if re.search(r',\d', str(v)) else float(str(v).strip())
        except ValueError:
            return None
    def t(v):
        return '' if v is None else (str(int(v)) if isinstance(v, float) and v.is_integer() else str(v)).strip()
    pos = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        r = list(r) + [None] * 26
        if not t(r[1]):
            continue
        anz = z(r[3])
        if not anz:
            continue
        preis, wert = z(r[20]), z(r[21])
        if wert is None and preis is not None:
            wert = round(preis * anz, 2)
        erf = r[14]
        if isinstance(erf, (dt.date, dt.datetime)):
            erf = erf.strftime('%Y-%m-%d')
        elif isinstance(erf, (int, float)):
            erf = (dt.date(1899, 12, 30) + dt.timedelta(days=int(erf))).isoformat()
        else:
            m = re.match(r'(\d{1,2})\.(\d{1,2})\.(\d{4})', str(erf or ''))
            erf = f'{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}' if m else None
        pos.append({'sprache': t(r[0]), 'karte': t(r[1]), 'set': t(r[2]), 'set_code': t(r[18]), 'code': t(r[5]),
                    'nummer': t(r[19]), 'anzahl': anz, 'box': t(r[4]), 'seltenheit': t(r[6]), 'zustand': t(r[9]),
                    'ek_stk': z(r[12]), 'preis_stk': preis, 'wert': wert,
                    'bereich': (t(r[22]).lower() or 'gewerblich'), 'bundle': t(r[24]), 'erfasst': erf, 'sku': t(r[16])})
    stand = dt.datetime.fromtimestamp(os.path.getmtime(pfad)).strftime('%Y-%m-%d')
    return pos, stand


# ---------- Drei-Wege-Abgleich ----------
def abgleichen(tab, exc, basis_t, basis_e, key, spalten, name, log):
    felder = [f for _, f in spalten]
    T, E = dict(mit_keys(tab, key)), dict(mit_keys(exc, key))
    BT, BE = dict(mit_keys(basis_t, key)), dict(mit_keys(basis_e, key))
    ergebnis = {}
    alle = list(T) + [k for k in E if k not in T] + [k for k in list(BT) + list(BE) if k not in T and k not in E]
    seen = set()
    for k in alle:
        if k in seen:
            continue
        seen.add(k)
        t, e, bt, be = T.get(k), E.get(k), BT.get(k), BE.get(k)
        label = ' / '.join(str((t or e or bt or be).get(f) or '') for f in key[:3] if (t or e or bt or be).get(f))
        if t and e:
            neu = {}
            for f in felder:
                tv, ev = t.get(f), e.get(f)
                if tv == ev:
                    neu[f] = tv
                elif bt is not None and be is not None and tv == bt.get(f):
                    neu[f] = ev; log.append(f'{name}: „{label}“ {f}: {fmt(tv)} → {fmt(ev)} (aus Excel)')
                elif bt is not None and be is not None and ev == be.get(f):
                    neu[f] = tv; log.append(f'{name}: „{label}“ {f}: {fmt(ev)} → {fmt(tv)} (aus Tabelle)')
                elif bt is None and be is None and not basis_t and not basis_e:
                    neu[f] = tv; log.append(f'{name}: „{label}“ {f}: Excel {fmt(ev)} → {fmt(tv)} (erster Abgleich, Tabelle gilt)')
                else:
                    neu[f] = tv; log.append(f'KONFLIKT {name}: „{label}“ {f}: Tabelle {fmt(tv)}, Excel {fmt(ev)} → Tabelle gilt')
            ergebnis[k] = neu
        elif t and not e:
            if be is not None and bt is not None and t == bt:
                log.append(f'{name}: „{label}“ in der Excel gelöscht → auch in der Tabelle entfernt')
            elif be is not None:
                ergebnis[k] = t; log.append(f'KONFLIKT {name}: „{label}“ in Excel gelöscht, in Tabelle geändert → bleibt')
            else:
                ergebnis[k] = t
                if basis_e or not basis_t:
                    log.append(f'{name}: „{label}“ neu (aus Tabelle)')
        elif e and not t:
            if bt is not None and be is not None and e == be:
                log.append(f'{name}: „{label}“ in der Tabelle gelöscht → auch in der Excel entfernt')
            elif bt is not None:
                ergebnis[k] = e; log.append(f'KONFLIKT {name}: „{label}“ in Tabelle gelöscht, in Excel geändert → bleibt')
            elif not basis_t and not basis_e:
                log.append(f'{name}: „{label}“ nur in alter Excel → nicht übernommen (erster Abgleich, Tabelle gilt)')
            else:
                ergebnis[k] = e; log.append(f'{name}: „{label}“ neu (aus Excel)')
    # Reihenfolge: Tabelle, neue Excel-Zeilen hinter ihrem Vorgänger in der Excel
    reihe = [k for k in T if k in ergebnis]
    vorher = None
    for k in E:
        if k in ergebnis and k not in reihe:
            reihe.insert(reihe.index(vorher) + 1 if vorher in reihe else len(reihe), k)
        if k in reihe:
            vorher = k
    reihe += [k for k in ergebnis if k not in reihe]
    return [ergebnis[k] for k in reihe]


def fmt(v):
    if v is None:
        return 'leer'
    if isinstance(v, float):
        return f'{v:.2f}'.replace('.', ',')
    return str(v)


# ---------- Summen ----------
def wert(r):
    return round(r['anzahl'] * r['preis_stk'], 2) if r.get('anzahl') is not None and isinstance(r.get('preis_stk'), float) else None


def summen(karten, sealed, ex_wert):
    sw = round(sum(wert(r) or 0 for r in sealed), 2)
    kw = round(sum(wert(r) or 0 for r in karten), 2)
    priv = round(sum(wert(r) or 0 for r in sealed + karten if r.get('bereich') != 'gewerblich'), 2)
    gew = round(sum(wert(r) or 0 for r in sealed + karten if r.get('bereich') == 'gewerblich') + (ex_wert or 0), 2)
    ek = round(sum(r['anzahl'] * r['ek_stk'] for r in sealed if isinstance(r.get('ek_stk'), float) and r.get('anzahl')), 2)
    return {'sealed': sw, 'karten': kw, 'gesamt': round(sw + kw, 2), 'privat': priv, 'gewerblich': gew, 'ek_sealed': ek,
            'ex_karten': ex_wert}


# ---------- Tabelle schreiben ----------
def text_fuer_tabelle(f, v):
    if v is None:
        return None
    if f in ZAHLEN:
        return v
    s = str(v)
    if f == 'nummer' or re.fullmatch(r"[\d\s.,/:%€$+\-]+", s) or s[:1] in '=+@-':
        return "'" + s
    return s


def zeilen_fuer_tabelle(rows, spalten, start, breite, formeln):
    out = []
    for i, r in enumerate(rows):
        z = start + i
        zeile = [None] * breite
        for b, f in spalten:
            zeile[spalte_idx(b)] = text_fuer_tabelle(f, r.get(f))
        for b, fo in formeln.items():
            zeile[spalte_idx(b)] = fo.format(z=z)
        out.append(zeile)
    return out


K_FORMELN = {'I': '=IF(H{z}="","",F{z}*H{z})'}
S_FORMELN = {'G': '=IF(F{z}="","",D{z}*F{z})', 'H': '=IF(E{z}="","",D{z}*E{z})'}
UEBERSICHT_FORMELN = [
    ['Gesamtwert', '=B3+B4+B5'],
    ['Stand', None],
    ['EX-Karten Bestand (gewerblich)', None],
    ['Sealed', '=Sealed!B1'],
    ['Karten', '=SUM(Karten!I2:I1000)'],
    ['EK Sealed (soweit bekannt)', '=Sealed!B2'],
    ['davon privat', '=SUMIF(Sealed!L5:L1000,"privat",Sealed!G5:G1000)+SUMIF(Karten!N2:N1000,"privat",Karten!I2:I1000)'],
    ['davon gewerblich', '=B3+SUMIF(Sealed!L5:L1000,"gewerblich",Sealed!G5:G1000)+SUMIF(Karten!N2:N1000,"gewerblich",Karten!I2:I1000)'],
]


def tabelle_edits(blatt, karten, sealed, tab_k, tab_s, ex_wert, heute, verlauf_neu, verlauf_alt_zeilen):
    edits = []
    if karten != tab_k:
        rows = zeilen_fuer_tabelle(karten, K_SPALTEN, K_START, 14, K_FORMELN)
        alt_ende = max([n for n in blatt.get(K_NAME, {}) if n >= K_START] or [K_START - 1])
        while K_START + len(rows) - 1 < alt_ende:
            rows.append([None] * 14)
        if rows:
            edits.append({'kind': 'writeCells', 'sheet': K_NAME, 'topLeft': f'A{K_START}', 'rows': rows})
    if sealed != tab_s:
        rows = zeilen_fuer_tabelle(sealed, S_SPALTEN, S_START, 12, S_FORMELN)
        alt_ende = max([n for n in blatt.get(S_NAME, {}) if n >= S_START] or [S_START - 1])
        while S_START + len(rows) - 1 < alt_ende:
            rows.append([None] * 12)
        if rows:
            edits.append({'kind': 'writeCells', 'sheet': S_NAME, 'topLeft': f'A{S_START}', 'rows': rows})
    # Übersicht: EX-Wert und Stand
    ue = blatt.get('Übersicht', {})
    alt_ex = zelle((ue.get(3) or [None, None])[1]) if ue.get(3) else None
    alt_stand = zelle((ue.get(2) or [None, None])[1]) if ue.get(2) else None
    if ex_wert is not None and (alt_ex is None or abs(float(alt_ex) - ex_wert) > 0.004):
        edits.append({'kind': 'writeCells', 'sheet': 'Übersicht', 'topLeft': 'B3', 'rows': [[ex_wert]]})
    if alt_stand != heute:
        edits.append({'kind': 'writeCells', 'sheet': 'Übersicht', 'topLeft': 'B2', 'rows': [[{'date': heute}]]})
    # Verlauf: Zeile für heute anlegen oder aktualisieren
    nr, zeile = verlauf_neu
    if zeile is not None:
        edits.append({'kind': 'writeCells', 'sheet': 'Verlauf', 'topLeft': f'A{nr}', 'rows': [zeile]})
    return edits


# ---------- Verlauf ----------
def verlauf_lesen(rows):
    out = []
    for nr in sorted(rows):
        if nr < 2:
            continue
        r = [zelle(v) for v in rows[nr]] + [None] * 6
        if not r[0]:
            continue
        out.append({'nr': nr, 'datum': str(r[0])[:10], 'sealed': r[1], 'karten': r[2], 'privat': r[4], 'ex_karten': r[5]})
    return out


def verlauf_heute(verlauf, s, heute):
    """(zeilennummer, zeile oder None wenn unverändert)."""
    werte = [s['sealed'], s['karten'], s['privat'], s['ex_karten']]
    for v in verlauf:
        if v['datum'] == heute:
            alt = [v['sealed'], v['karten'], v['privat'], v['ex_karten']]
            if all(a is not None and b is not None and abs(float(a) - float(b)) < 0.005 for a, b in zip(alt, werte) if b is not None):
                return v['nr'], None
            return v['nr'], [{'date': heute}, s['sealed'], s['karten'], f'=B{v["nr"]}+C{v["nr"]}', s['privat'], s['ex_karten']]
    nr = (max([v['nr'] for v in verlauf]) if verlauf else 1) + 1
    return nr, [{'date': heute}, s['sealed'], s['karten'], f'=B{nr}+C{nr}', s['privat'], s['ex_karten']]


# ---------- Excel schreiben ----------
def excel_schreiben(vorlage, ziel, karten, sealed, s, heute, verlauf):
    import openpyxl
    from copy import copy as kopie
    from openpyxl.styles import Font
    wb = openpyxl.load_workbook(vorlage)
    eur = '#,##0.00 "€"'
    def stil(ws, quelle, ziel_z, spalten):
        for c in range(1, spalten + 1):
            q, z = ws.cell(quelle, c), ws.cell(ziel_z, c)
            if q.has_style:
                z.font, z.number_format, z.alignment, z.border, z.fill = kopie(q.font), q.number_format, kopie(q.alignment), kopie(q.border), kopie(q.fill)
    def befuellen(ws, rows, spalten, start, breite, formeln):
        alt_ende = ws.max_row
        muster = start
        for i, r in enumerate(rows):
            z = start + i
            stil(ws, muster, z, breite)
            for b, f in spalten:
                v = r.get(f)
                ws.cell(z, spalte_idx(b) + 1).value = v
            for b, fo in formeln.items():
                ws.cell(z, spalte_idx(b) + 1).value = fo.format(z=z)
        for z in range(start + len(rows), max(alt_ende, start + len(rows)) + 1):
            for c in range(1, breite + 1):
                ws.cell(z, c).value = None
    befuellen(wb[K_NAME], karten, K_SPALTEN, K_START, 14, K_FORMELN)
    befuellen(wb[S_NAME], sealed, S_SPALTEN, S_START, 12, S_FORMELN)
    ws = wb[S_NAME]
    ws['B1'] = '=SUM(G5:G1000)'; ws['B2'] = '=SUM(H5:H1000)'
    ws['D1'] = 'Preise: Cardmarket, Median der 5 günstigsten privaten Angebote (DE-Verkäufer, passende Sprache; sonst EU, siehe Notiz)'
    ws['D1'].font = Font(name='Arial', size=9, italic=True)
    u = wb['Übersicht']
    for z in range(1, 12):
        for c in (1, 2):
            u.cell(z, c).value = None
    for i, (a, b) in enumerate(UEBERSICHT_FORMELN, start=1):
        u.cell(i, 1).value = a; u.cell(i, 1).font = Font(name='Arial', bold=(i == 1))
        u.cell(i, 2).font = Font(name='Arial', bold=(i == 1))
        if b:
            u.cell(i, 2).value = b; u.cell(i, 2).number_format = eur
    u['B2'] = dt.datetime.strptime(heute, '%Y-%m-%d'); u['B2'].number_format = 'DD.MM.YYYY'
    u['B3'] = s['ex_karten'] or 0; u['B3'].number_format = eur
    u['A10'] = 'Preise: Cardmarket, Median der 5 günstigsten privaten Angebote'; u['A10'].font = Font(name='Arial', size=9, italic=True)
    u['A11'] = 'Diese Datei wird täglich um 12 Uhr mit der Claude-Tabelle abgeglichen. Änderungen hier werden übernommen.'
    u['A11'].font = Font(name='Arial', size=9, italic=True)
    v = wb['Verlauf']
    for i, h in enumerate(['Datum', 'Sealed', 'Karten', 'Gesamt', 'Privat', 'EX-Karten (gewerblich)'], start=1):
        v.cell(1, i).value = h; v.cell(1, i).font = Font(name='Arial', bold=True)
    for z in range(2, max(v.max_row, len(verlauf) + 1) + 1):
        for c in range(1, 7):
            v.cell(z, c).value = None
    for i, e in enumerate(verlauf, start=2):
        v.cell(i, 1).value = dt.datetime.strptime(e['datum'], '%Y-%m-%d'); v.cell(i, 1).number_format = 'DD.MM.YYYY'
        for c, f in ((2, 'sealed'), (3, 'karten'), (5, 'privat'), (6, 'ex_karten')):
            v.cell(i, c).value = e.get(f); v.cell(i, c).number_format = eur
        v.cell(i, 4).value = f'=B{i}+C{i}'; v.cell(i, 4).number_format = eur
        for c in range(1, 7):
            v.cell(i, c).font = Font(name='Arial')
    wb.save(ziel)


# ---------- App-Daten ----------
def sammlung_json(karten, sealed, s, heute, verlauf, ex_pos, ex_stand):
    sp = [{'sprache': r['sprache'], 'kategorie': r['kategorie'], 'produkt': r['produkt'], 'anzahl': r['anzahl'],
           'ek_stk': r['ek_stk'], 'preis_stk': r['preis_stk'], 'wert': wert(r), 'bereich': r.get('bereich') or 'privat'}
          for r in sealed]
    kp = [{'karte': r['karte'], 'set': r['set'], 'nummer': r['nummer'], 'sprache': r['sprache'], 'zustand': r['zustand'],
           'anzahl': r['anzahl'], 'ek_stk': r['ek_stk'], 'preis_stk': r['preis_stk'], 'wert': wert(r),
           'bereich': r.get('bereich') or 'privat'} for r in karten]
    d = {'stand': heute, 'sheet_url': SHEET_URL, 'gesamt': s['gesamt'],
         'sealed': {'wert': s['sealed'], 'ek_bekannt': s['ek_sealed'], 'positionen': sp},
         'karten': {'wert': s['karten'], 'positionen': kp},
         'verlauf': [{'datum': v['datum'], 'sealed': v['sealed'], 'karten': v['karten'],
                      'gesamt': round((v['sealed'] or 0) + (v['karten'] or 0), 2),
                      **({'privat': v['privat']} if v.get('privat') is not None else {}),
                      **({'ex_karten': v['ex_karten']} if v.get('ex_karten') is not None else {})} for v in verlauf],
         'privat_wert': s['privat'], 'gewerblich_wert': s['gewerblich'],
         'abgleich': dt.datetime.now().strftime('%Y-%m-%d %H:%M')}
    if s['ex_karten'] is not None:
        d['ex_karten_gewerblich'] = {'wert': s['ex_karten'], 'stueck': int(sum(p['anzahl'] for p in ex_pos or [])),
                                     'quelle': 'Bestandslisten/Bestandsliste-Karten.xlsx', 'stand': ex_stand, 'bereich': 'gewerblich'}
    if ex_pos is not None:
        d['ex_karten'] = {'stand': ex_stand, 'positionen': ex_pos}
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tabelle', required=True)
    ap.add_argument('--excel')
    ap.add_argument('--ex')
    ap.add_argument('--stand')
    ap.add_argument('--aus', required=True)
    ap.add_argument('--heute', default=dt.date.today().isoformat())
    ap.add_argument('--alte-ex-positionen', help='sammlung.json vom letzten Mal (für EX-Karten, wenn Laptop aus)')
    a = ap.parse_args()
    os.makedirs(a.aus, exist_ok=True)
    log = []

    blatt, revision = tabelle_lesen(a.tabelle)
    for n in (K_NAME, S_NAME, 'Verlauf'):
        if n not in blatt:
            sys.exit(f'FEHLER: Blatt {n} fehlt in {a.tabelle}')
    tab_k = daten_aus_rows(blatt[K_NAME], K_START, K_SPALTEN, K_KEY)
    tab_s = daten_aus_rows(blatt[S_NAME], S_START, S_SPALTEN, S_KEY)

    stand = json.load(open(a.stand, encoding='utf-8')) if a.stand and os.path.exists(a.stand) else None
    laptop = bool(a.excel and os.path.exists(a.excel))

    if laptop:
        exc = excel_lesen(a.excel)
        bt = stand['basis_tabelle'] if stand else {K_NAME: [], S_NAME: []}
        be = stand['basis_excel'] if stand else {K_NAME: [], S_NAME: []}
        karten = abgleichen(tab_k, exc[K_NAME], bt[K_NAME], be[K_NAME], K_KEY, K_SPALTEN, 'Karten', log)
        sealed = abgleichen(tab_s, exc[S_NAME], bt[S_NAME], be[S_NAME], S_KEY, S_SPALTEN, 'Sealed', log)
    else:
        exc = None
        karten, sealed = tab_k, tab_s
        log.append('Laptop nicht erreichbar: nur Tabelle → App. Excel wird beim nächsten Abgleich nachgezogen.')
    for r in karten + sealed:
        if not r.get('bereich'):
            r['bereich'] = 'privat'

    # EX-Karten (gewerblich)
    ex_pos, ex_stand, ex_wert = None, None, None
    if a.ex and os.path.exists(a.ex):
        ex_pos, ex_stand = ex_karten_lesen(a.ex)
        ex_wert = round(sum(p['wert'] or 0 for p in ex_pos), 2)
    elif a.alte_ex_positionen and os.path.exists(a.alte_ex_positionen):
        alt = json.load(open(a.alte_ex_positionen, encoding='utf-8'))
        if alt.get('ex_karten'):
            ex_pos, ex_stand = alt['ex_karten']['positionen'], alt['ex_karten'].get('stand')
            ex_wert = round(sum(p.get('wert') or 0 for p in ex_pos), 2)
    if ex_wert is None:
        ue3 = blatt.get('Übersicht', {}).get(3)
        ex_wert = zelle(ue3[1]) if ue3 else None

    s = summen(karten, sealed, ex_wert)
    verlauf = verlauf_lesen(blatt['Verlauf'])
    nr, vzeile = verlauf_heute(verlauf, s, a.heute)
    neu_eintrag = {'nr': nr, 'datum': a.heute, 'sealed': s['sealed'], 'karten': s['karten'], 'privat': s['privat'], 'ex_karten': s['ex_karten']}
    verlauf_ges = [v for v in verlauf if v['datum'] != a.heute] + [neu_eintrag]
    verlauf_ges.sort(key=lambda v: v['datum'])

    edits = tabelle_edits(blatt, karten, sealed, tab_k, tab_s, ex_wert, a.heute, (nr, vzeile), verlauf)
    json.dump(edits, open(os.path.join(a.aus, 'tabelle_edits.json'), 'w', encoding='utf-8'), ensure_ascii=False)

    excel_neu = False
    if laptop and (exc[K_NAME] != karten or exc[S_NAME] != sealed or True):
        # Excel immer neu schreiben (Übersicht/Verlauf/Stand), aber nur melden, wenn sich Daten geändert haben
        excel_schreiben(a.excel, os.path.join(a.aus, 'Bestandsliste TCG.xlsx'), karten, sealed, s, a.heute, verlauf_ges)
        excel_neu = True

    sj = sammlung_json(karten, sealed, s, a.heute, verlauf_ges, ex_pos, ex_stand)
    json.dump(sj, open(os.path.join(a.aus, 'sammlung.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    basis = {K_NAME: karten, S_NAME: sealed}
    zeit = dt.datetime.now().isoformat(timespec='seconds')
    if laptop:
        json.dump({'zeit': zeit, 'basis_tabelle': basis, 'basis_excel': basis},
                  open(os.path.join(a.aus, 'stand.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        json.dump({'zeit': zeit, 'basis_tabelle': basis, 'basis_excel': exc},
                  open(os.path.join(a.aus, 'stand_excel_nicht_geschrieben.json'), 'w', encoding='utf-8'), ensure_ascii=False)

    daten_geaendert = [l for l in log if not l.startswith('Laptop')]
    status = {'revision_gelesen': revision, 'tabelle_aendern': bool(edits), 'excel_neu': excel_neu,
              'laptop': laptop, 'aenderungen': len(daten_geaendert),
              'konflikte': sum(1 for l in log if l.startswith('KONFLIKT')), 'summen': s}
    json.dump(status, open(os.path.join(a.aus, 'status.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    eur = lambda x: ('—' if x is None else f'{x:,.2f} €'.replace(',', 'X').replace('.', ',').replace('X', '.'))
    with open(os.path.join(a.aus, 'bericht.md'), 'w', encoding='utf-8') as f:
        f.write(f'# Abgleich {a.heute}\n\n')
        f.write(f'Sammlung privat: {eur(s["privat"])} · Sealed {eur(s["sealed"])} · Karten {eur(s["karten"])} · EX-Karten gewerblich {eur(s["ex_karten"])}\n\n')
        f.write('## Änderungen\n' + ('\n'.join('- ' + l for l in log) if log else '- keine') + '\n')
    print(json.dumps(status, ensure_ascii=False))
    print('\n'.join(log) if log else 'keine Datenänderungen')


if __name__ == '__main__':
    main()
