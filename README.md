# Reselling-Buch

Private App für Einkauf, Bestand, Verkauf und Buchhaltung (PC + Handy).
Enthält keine Daten und keine Zugangsdaten – die Daten liegen in einer privaten Google-Tabelle,
der Zugang wird pro Gerät über einen persönlichen Einrichtungs-Link gespeichert.

Ausnahme: `data/sammlung.enc` (private Sammlung) liegt nur **verschlüsselt** hier (AES-256, Schlüssel = App-Zugang).
Hochladen/aktualisieren: `powershell -ExecutionPolicy Bypass -File werkzeuge\sammlung-hochladen.ps1`
