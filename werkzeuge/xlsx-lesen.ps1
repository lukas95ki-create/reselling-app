param(
  [Parameter(Mandatory)][string]$Datei,
  [string]$Blatt = 'Bestand'
)
# Liest ein Tabellenblatt aus einer .xlsx-Datei (ohne Excel) und gibt die Zeilen als Objekte
# mit den Spaltenbuchstaben als Eigenschaften zurueck (A, B, C ...). Werte: Zahl oder Text.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
# Kopie lesen, damit eine in Excel geoeffnete Datei nicht stoert
$kopie = Join-Path $env:TEMP ("xlsx-" + [guid]::NewGuid() + '.zip')
Copy-Item -LiteralPath $Datei -Destination $kopie
$zip = [IO.Compression.ZipFile]::OpenRead($kopie)
try {
  function Xml-Lesen($name) {
    $e = $zip.GetEntry($name); if (-not $e) { return $null }
    $r = New-Object IO.StreamReader($e.Open(), [Text.Encoding]::UTF8); try { [xml]$r.ReadToEnd() } finally { $r.Close() }
  }
  $ns = @{ m = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'; r = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships' }
  $strings = @()
  $sst = Xml-Lesen 'xl/sharedStrings.xml'
  if ($sst) { $strings = @($sst.sst.si | ForEach-Object { ($_.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join '' }) }
  $wb = Xml-Lesen 'xl/workbook.xml'
  $sheet = $wb.workbook.sheets.sheet | Where-Object { $_.name -eq $Blatt }
  if (-not $sheet) { throw "Blatt '$Blatt' nicht gefunden. Vorhanden: " + (($wb.workbook.sheets.sheet | ForEach-Object name) -join ', ') }
  $rid = $sheet.GetAttribute('id', $ns.r)
  $rels = Xml-Lesen 'xl/_rels/workbook.xml.rels'
  $ziel = ($rels.Relationships.Relationship | Where-Object { $_.Id -eq $rid }).Target
  $pfad = if ($ziel.StartsWith('/')) { $ziel.TrimStart('/') } else { 'xl/' + $ziel }
  $ws = Xml-Lesen $pfad
  $inv = [Globalization.CultureInfo]::InvariantCulture
  foreach ($row in $ws.worksheet.sheetData.row) {
    $o = [ordered]@{ _zeile = [int]$row.r }
    foreach ($c in $row.c) {
      $spalte = ($c.r -replace '\d', '')
      $t = $c.GetAttribute('t'); $v = $c.v
      if ($t -eq 's') { $wert = $strings[[int]$v] }
      elseif ($t -eq 'inlineStr') { $wert = $c.is.InnerText }
      elseif ($t -eq 'str' -or $t -eq 'b' -or $t -eq 'e') { $wert = [string]$v }
      elseif ($v -ne $null -and $v -ne '') { $wert = [double]::Parse($v, $inv) }
      else { $wert = $null }
      $o[$spalte] = $wert
    }
    [pscustomobject]$o
  }
} finally { $zip.Dispose(); Remove-Item -LiteralPath $kopie -ErrorAction SilentlyContinue }
