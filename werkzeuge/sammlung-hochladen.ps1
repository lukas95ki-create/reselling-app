param(
  # Quelle: die unverschluesselte Sammlungs-Datei (bleibt nur auf diesem PC)
  [string]$Quelle = 'C:\Users\HP\Desktop\TCG\sammlung.json',
  # Zugang (Token + URL) der Verkaufsuebersicht - derselbe wie in der App
  [string]$Zugang = (Join-Path $env:USERPROFILE '.claude\skills\einkauf-eintragen\zugang.json'),
  # Nur verschluesseln, nicht committen/pushen
  [switch]$OhnePush
)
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

$jsonText = [IO.File]::ReadAllText($Quelle, [Text.Encoding]::UTF8)
$null = $jsonText | ConvertFrom-Json   # bricht ab, wenn die Datei kein gueltiges JSON ist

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
  git push -q origin main
  if ($LASTEXITCODE -ne 0) { throw 'Push fehlgeschlagen.' }
  Write-Output 'Hochgeladen. Die App zeigt den neuen Stand in ca. 1 Minute.'
} finally { Pop-Location }
