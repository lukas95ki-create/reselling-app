# Wird von der geplanten Windows-Aufgabe "Reselling-Buch Sammlung hochladen" aufgerufen.
# Fuehrt sammlung-hochladen.ps1 aus und schreibt die Ausgabe in ein Log (nur lokal, nicht im Repo).
$logDir = Join-Path $env:LOCALAPPDATA 'reselling-app'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'sammlung-upload.log'
"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" | Out-File -Append -Encoding utf8 $log
try {
  & (Join-Path $PSScriptRoot 'sammlung-hochladen.ps1') *>&1 | Out-File -Append -Encoding utf8 $log
} catch {
  "FEHLER: $_" | Out-File -Append -Encoding utf8 $log
  exit 1
}
