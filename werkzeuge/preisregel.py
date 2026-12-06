"""Lukas' eBay-Preisregel (06.12.2026).
Basis = EK, wenn bekannt, sonst Marktpreis (Cardmarket).
Netto = VK + Versand(Käufer) − eBay (11 % vom Gesamtbetrag + 0,35 €) − echtes Porto − Verpackung (0,10 €)
Bedingungen: Gewinn = Netto − Basis ≥ max(1,00 €, 25 % der Basis)  UND  VK ≥ Basis × 1,45
VK = kleinster Preis auf ,99, der beides erfüllt.
Warnung: VK > 5 × Basis (und Basis ≥ 0,50 €) → evtl. zu teuer, Lukas fragen."""
import math
def netto(vk, versand=0.95, porto=0.95, pack=0.10):
    g = vk + versand
    return g - (0.11 * g + 0.35) - porto - pack
def preis(basis, versand=0.95, porto=0.95):
    ziel = max(1.00, 0.25 * basis)
    vk = 0.99
    while netto(vk, versand, porto) - basis < ziel - 1e-9 or vk < basis * 1.45 - 1e-9:
        vk += 1.0
    return round(vk, 2)
def gewinn(vk, basis, versand=0.95, porto=0.95):
    return round(netto(vk, versand, porto) - basis, 2)
