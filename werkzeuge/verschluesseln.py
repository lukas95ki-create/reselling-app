#!/usr/bin/env python3
"""Verschlüsselt sammlung.json für die App -> data/sammlung.enc (Format v2).

Braucht KEIN Geheimnis: verschlüsselt wird mit dem öffentlichen Schlüssel data/oeffentlich.jwk
(ECDH P-256 + AES-256-GCM). Den passenden privaten Schlüssel hat nur die App: er liegt
verschlüsselt in data/schluessel.enc und lässt sich nur mit dem App-Zugang (Token) öffnen.
Eingerichtet wird das Schlüsselpaar einmalig auf dem Laptop mit werkzeuge/einrichten.ps1.

Aufruf: python3 -I verschluesseln.py sammlung.json REPO_ORDNER
"""
import base64, hashlib, json, os, sys
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

INFO = b'reselling-buch-sammlung-v2'


def b64u_dec(s):
    return base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def oeffentlich_laden(pfad):
    j = json.load(open(pfad, encoding='utf-8'))
    x, y = int.from_bytes(b64u_dec(j['x']), 'big'), int.from_bytes(b64u_dec(j['y']), 'big')
    return ec.EllipticCurvePublicNumbers(x, y, ec.SECP256R1()).public_key()


def verschluesseln(klartext: bytes, empf):
    eph = ec.generate_private_key(ec.SECP256R1())
    geteilt = eph.exchange(ec.ECDH(), empf)
    key = hashlib.sha256(geteilt + INFO).digest()
    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, klartext, None)
    n = eph.public_key().public_numbers()
    epk = {'kty': 'EC', 'crv': 'P-256', 'x': b64u(n.x.to_bytes(32, 'big')), 'y': b64u(n.y.to_bytes(32, 'big'))}
    return {'v': 2, 'epk': epk, 'iv': base64.b64encode(iv).decode(), 'ct': base64.b64encode(ct).decode()}


def main():
    quelle, repo = sys.argv[1], sys.argv[2]
    daten = json.load(open(quelle, encoding='utf-8'))          # bricht ab, wenn kein gültiges JSON
    klar = json.dumps(daten, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    paket = verschluesseln(klar, oeffentlich_laden(os.path.join(repo, 'data', 'oeffentlich.jwk')))
    ziel = os.path.join(repo, 'data', 'sammlung.enc')
    with open(ziel, 'w', encoding='utf-8') as f:
        json.dump(paket, f, separators=(',', ':'))
    print('Verschlüsselt:', ziel, len(klar), 'Bytes')


if __name__ == '__main__':
    main()
