param(
  # Quelle: die unverschluesselte Sammlungs-Datei (bleibt nur auf diesem PC)
  [string]$Quelle = 'C:\Users\HP\Desktop\TCG\_System\sammlung.json',
  # Zugang (Token + URL) der Verkaufsuebersicht - derselbe wie in der App
  [string]$Zugang = (Join-Path $env:USERPROFILE '.claude\skills\einkauf-eintragen\zugang.json'),
  # EX-Karten (gewerblich): Excel-Liste, Blatt "Bestand" - wird mit in die verschluesselte Datei gepackt
  [string]$Karten = 'C:\Users\HP\Desktop\TCG\Bestandslisten\Bestandsliste-Karten.xlsx',
  # Nur verschluesseln, nicht committen/pushen
  [switch]$OhnePush,
  # Auch hochladen, wenn sich nichts geaendert hat
  [switch]$Immer
)
# NOTFALL-WERKZEUG: Normal schreibt der taegliche Abgleich (werkzeuge/ABGLEICH.md) data/sammlung.enc.
# Verschluesselt die Sammlung und legt sie als data/sammlung.enc ins Repo der App.
# Verfahren (muss zu app.js passen): PBKDF2-SHA256(Token, Salz, 150000) -> 64 Byte;
# Byte 0-31 = AES-256-CBC-Schluessel, Byte 32-63 = HMAC-SHA256-Schluessel; MAC ueber IV + Geheimtext.
# Ohne den Token ist die Datei nicht lesbar. Die unverschluesselte JSON kommt NIE ins Repo.
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ziel = Join-Path $repo 'data\sammlung.enc'

if (-not (Test-Path $Quelle)) { throw "Quelle fehlt: $Quelle" }
if (-not (Test-Path $Zugang)) { throw "Zugang fehlt: $Zugang" }
$token = (Get-Content $Zugang -Raw -Encoding UTF8 | ConvertFrom-Json).token
if (-not $token) { throw 'Kein Token im Zugang gefunden.' }

$daten = [IO.File]::ReadAllText($Quelle, [Text.Encoding]::UTF8) | ConvertFrom-Json   # bricht ab, wenn kein gueltiges JSON

# EX-Karten aus der Excel-Liste (Spalten siehe Kopfzeile: A Sprache, B Karte, C Set, D Bestand, E Box, F Kartencode,
# G Seltenheit, J Zustand, M EK/Stk, O Erfasst am, Q SKU, S Set-Code, T Kartennr., U Marktpreis/Stk, V Marktwert, W Bereich, Y Bundle-Check)
if ($Karten -and (Test-Path -LiteralPath $Karten)) {
  $zeilen = & (Join-Path $PSScriptRoot 'xlsx-lesen.ps1') -Datei $Karten -Blatt 'Bestand'
  $zahl = { param($v) if ($v -is [double]) { $v } elseif ("$v".Trim() -ne '') { $x = 0.0; if ([double]::TryParse(("$v".Trim() -replace ',', '.'), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$x)) { $x } else { $null } } else { $null } }
  $datum = { param($v) if ($v -is [double]) { [DateTime]::FromOADate($v).ToString('yyyy-MM-dd') } elseif ("$v" -match '^(\d{1,2})\.(\d{1,2})\.(\d{4})') { '{0}-{1:00}-{2:00}' -f $Matches[3], [int]$Matches[2], [int]$Matches[1] } else { $null } }
  $pos = foreach ($z in $zeilen) {
    if ($z._zeile -lt 2 -or -not "$($z.B)".Trim()) { continue }
    $anz = & $zahl $z.D; if (-not $anz) { continue }
    [ordered]@{
      sprache = "$($z.A)".Trim(); karte = "$($z.B)".Trim(); set = "$($z.C)".Trim(); set_code = "$($z.S)".Trim()
      code = "$($z.F)".Trim(); nummer = "$($z.T)".Trim(); anzahl = $anz; box = "$($z.E)".Trim()
      seltenheit = "$($z.G)".Trim(); zustand = "$($z.J)".Trim(); ek_stk = (& $zahl $z.M); preis_stk = (& $zahl $z.U)
      wert = (& $zahl $z.V); bereich = $(if ("$($z.W)".Trim()) { "$($z.W)".Trim().ToLower() } else { 'gewerblich' })
      bundle = "$($z.Y)".Trim(); erfasst = (& $datum $z.O); sku = "$($z.Q)".Trim()
    }
  }
  $pos = @($pos)
  $daten | Add-Member -NotePropertyName ex_karten -Force -NotePropertyValue ([ordered]@{
    stand = (Get-Item -LiteralPath $Karten).LastWriteTime.ToString('yyyy-MM-dd'); positionen = $pos })
  Write-Output ("EX-Karten: {0} Zeilen, {1} Stk" -f $pos.Count, (($pos | ForEach-Object { $_.anzahl }) | Measure-Object -Sum).Sum)
} else { Write-Output "EX-Karten-Liste nicht gefunden, wird uebersprungen: $Karten" }

$jsonText = $daten | ConvertTo-Json -Depth 8 -Compress

# Nur hochladen, wenn sich der Inhalt geaendert hat (Pruefsumme lokal, nicht im Repo)
$merker = Join-Path $repo 'data\.letzter-stand'
$hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($jsonText))).Replace('-', '')
if (-not $Immer -and -not $OhnePush -and (Test-Path $merker) -and ((Get-Content $merker -Raw).Trim() -eq $hash) -and (Test-Path $ziel)) {
  Write-Output 'Keine Aenderung seit dem letzten Hochladen.'; return
}

$utf8 = New-Object Text.UTF8Encoding $false
$kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes(
  $utf8.GetBytes($token), $utf8.GetBytes('reselling-buch-sammlung-v1'), 150000,
  [Security.Cryptography.HashAlgorithmName]::SHA256)
$bits = $kdf.GetBytes(64)
$encKey = $bits[0..31]; $macKey = $bits[32..63]

$aes = [Security.Cryptography.Aes]::Create()
$aes.KeySize = 256; $aes.Mode = 'CBC'; $aes.Padding = 'PKCS7'
$aes.Key = [byte[]]$encKey; $aes.GenerateIV()
$klar = $utf8.GetBytes($jsonText)
$ct = $aes.CreateEncryptor().TransformFinalBlock($klar, 0, $klar.Length)
$iv = $aes.IV

$hmac = New-Object Security.Cryptography.HMACSHA256 (,[byte[]]$macKey)
$mac = $hmac.ComputeHash([byte[]]($iv + $ct))

$paket = [ordered]@{ v = 1; iv = [Convert]::ToBase64String($iv); ct = [Convert]::ToBase64String($ct); mac = [Convert]::ToBase64String($mac) }
New-Item -ItemType Directory -Force (Split-Path $ziel) | Out-Null
[IO.File]::WriteAllText($ziel, ($paket | ConvertTo-Json -Compress), $utf8)
Write-Output "Verschluesselt: $ziel"

if ($OhnePush) { return }
Push-Location $repo
try {
  git add -- data/sammlung.enc
  git diff --cached --quiet -- data/sammlung.enc
  if ($LASTEXITCODE -eq 0) { Write-Output 'Keine Aenderung.'; return }
  git commit -q -m "Sammlung aktualisiert (verschluesselt)" -- data/sammlung.enc
  git pull --rebase --autostash -q origin main
  git push -q origin main
  if ($LASTEXITCODE -ne 0) { throw 'Push fehlgeschlagen.' }
  Set-Content -Path $merker -Value $hash -Encoding ASCII
  Write-Output 'Hochgeladen. Die App zeigt den neuen Stand in ca. 1 Minute.'
} finally { Pop-Location }
