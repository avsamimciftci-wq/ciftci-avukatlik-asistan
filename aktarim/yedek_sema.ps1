<#
  İcra Profesörü yedeğinin YAPISINI (tablo ve sütun adlarını) çıkarır; içindeki VERİYİ okumaz.
  Amaç: keşif, kesin süre ve diğer süreli işlerin hangi tablolarda tutulduğunu bulmak.
  Yalnızca okur: pg_restore -s (yalnızca şema) ile en yeni yedeği okur, veritabanına bağlanmaz,
  yedeğe ya da İcra Profesörü'ne hiçbir şey yazmaz. Müvekkil, dosya, tutar gibi hiçbir kayıt çıktıya girmez.

  Kullanım (sekreter makinesinde, yönetici gerekmez):
    powershell -ExecutionPolicy Bypass -File .\yedek_sema.ps1
  Çıktı: Masaüstünde "icraprof_sema.txt". Bu dosyayı Kurucu Avukata / Claude'a gönderin.
#>
param(
  [string]$YedekKlasoru = 'D:\MeseYedek',
  [string]$Cikti = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'icraprof_sema.txt'),
  [string]$SemaDosyasi   # sınama için: pg_restore yerine hazır şema metni okunur
)
$ErrorActionPreference = 'Stop'

if ($SemaDosyasi) {
  $metin = Get-Content $SemaDosyasi -Raw -Encoding UTF8; $yedekAd = "(sınama) $SemaDosyasi"
} else {
  $pgr = 'C:\Program Files\PostgreSQL\9.5\bin\pg_restore.exe'
  if (-not (Test-Path $pgr)) { $pgr = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_restore.exe' -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName }
  if (-not $pgr) { throw "pg_restore.exe bulunamadı (C:\Program Files\PostgreSQL\...\bin)." }
  $yedek = Get-ChildItem $YedekKlasoru -File -Filter 'MeseIcra_Yedek_*.backup' | Sort-Object Name -Descending |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddMinutes(-30) } | Select-Object -First 1
  if (-not $yedek) { throw "$YedekKlasoru içinde tamamlanmış yedek bulunamadı." }
  $yedekAd = $yedek.Name
  Write-Host "Yedek okunuyor (yalnızca yapı): $yedekAd ..."
  $metin = (& $pgr -s -f - $yedek.FullName 2>$null) -join "`n"
  if ($LASTEXITCODE -ne 0) { throw "pg_restore hata kodu $LASTEXITCODE" }
}

# CREATE TABLE bloklarını ayrıştır
$tablolar = [ordered]@{}
$ad = $null
foreach ($l in $metin -split "`r?`n") {
  if ($l -match '^CREATE TABLE ("?[\w\.]+"?) \($') { $ad = $Matches[1] -replace '"', ''; $tablolar[$ad] = New-Object Collections.Generic.List[string]; continue }
  if (-not $ad) { continue }
  if ($l -match '^\);' -or $l -match '^\)') { $ad = $null; continue }
  if ($l -match '^\s+"?(\w+)"?\s+(.+?),?$' -and $l -notmatch '^\s+CONSTRAINT') { $tablolar[$ad].Add(("{0} ({1})" -f $Matches[1], ($Matches[2] -replace '\s+(NOT NULL|DEFAULT .*)$', ''))) }
}
if ($tablolar.Count -eq 0) { throw "Yedekte tablo tanımı bulunamadı." }

$tarihli = '\((date|timestamp[^)]*|time[^)]*)\)$'
$anahtar = 'sure|süre|ajanda|gorev|görev|hatirlat|hatırlat|yapilacak|takip|kesif|keşif|is_|isler|islem|etkinlik|randevu|termin|takvim|durusma|tebli'

$sb = New-Object Text.StringBuilder
[void]$sb.AppendLine("İcra Profesörü yedek yapısı · $yedekAd · $(Get-Date -Format 'yyyy-MM-dd HH:mm') · $env:COMPUTERNAME")
[void]$sb.AppendLine("Toplam tablo: $($tablolar.Count). Yalnızca tablo/sütun adları ve türleri; kayıt verisi yok.")
[void]$sb.AppendLine("")
[void]$sb.AppendLine("=== 1) Adı süreli işe benzeyen VE tarih sütunu olan tablolar ===")
foreach ($t in $tablolar.Keys) {
  $tar = $tablolar[$t] | Where-Object { $_ -match $tarihli }
  if ($tar -and $t -match $anahtar) { [void]$sb.AppendLine("$t"); foreach ($s in $tablolar[$t]) { [void]$sb.AppendLine("    $s") } }
}
[void]$sb.AppendLine("")
[void]$sb.AppendLine("=== 2) Tarih sütunu olan diğer tablolar (yalnızca tarih sütunları) ===")
foreach ($t in $tablolar.Keys) {
  $tar = $tablolar[$t] | Where-Object { $_ -match $tarihli }
  if ($tar -and $t -notmatch $anahtar) { [void]$sb.AppendLine("$t :  " + ($tar -join ' · ')) }
}
[void]$sb.AppendLine("")
[void]$sb.AppendLine("=== 3) Bütün tablolar ve sütunları ===")
foreach ($t in $tablolar.Keys) { [void]$sb.AppendLine("$t :  " + ($tablolar[$t] -join ' · ')) }

Set-Content -Path $Cikti -Value $sb.ToString() -Encoding UTF8
Write-Host ""
Write-Host "Tamam: $($tablolar.Count) tablonun yapısı yazıldı -> $Cikti" -ForegroundColor Green
Write-Host "Bu dosyayı gönderin; içinde müvekkil/dosya verisi yoktur."
