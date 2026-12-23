<#
  Teşhis (yalnızca okur): Büro Asistanı'nda "İcra Profesörü'nde silindi" görünen ama Meşe'de duran duruşmalar
  en yeni yedekte nerede, hangi kimlikle duruyor?
  D:\MeseYedek içindeki en yeni tamamlanmış yedeği pg_restore akışıyla okur; veritabanına bağlanmaz, hiçbir yere yazmaz
  (yalnızca Masaüstüne teshis.txt). İnternete bir şey göndermez.
  Çalıştırma (sekreter bilgisayarında, normal PowerShell):
    powershell -ExecutionPolicy Bypass -File teshis_eksik_durusmalar.ps1
#>
param([string]$YedekKlasor = 'D:\MeseYedek',
      [string]$PgRestore = 'C:\Program Files\PostgreSQL\9.5\bin\pg_restore.exe',
      [string]$Cikti = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'teshis.txt'))
$ErrorActionPreference = 'Stop'

# Büro Asistanı'nda karşılığı olmayan dosyalar (esas no) ve eski duruşma kimlikleri
$ESASLAR = '2024/72','2026/320','2026/545','2025/69','2025/253','2024/674','2026/853','2026/551','2022/224','2025/354',
           '2025/473','2026/13','2026/4','2026/195','2025/906','2025/1717','2024/681','2025/565','2026/328','2024/1174'
$ESKI_ID = '6885'   # 2024/72'nin 4 Aralık'taki duruşma kimliği

$yedek = Get-ChildItem $YedekKlasor -File -Filter 'MeseIcra_Yedek_*.backup' | Sort-Object Name -Descending | Select-Object -First 1
if (-not $yedek) { throw "$YedekKlasor içinde yedek yok." }
$bugun = (Get-Date).ToString('yyyy-MM-dd')
$out = New-Object Collections.Generic.List[string]
function S([string]$m) { $out.Add($m); Write-Output $m }
S "Yedek: $($yedek.Name)  ($($yedek.LastWriteTime))"

# Yedekteki BÜTÜN tablo adları (duruşma geçenleri göstermek için)
$liste = & $PgRestore -l $yedek.FullName | Where-Object { $_ -match ' TABLE DATA ' }
S "`n== Adında 'durusma' / 'uyap' / 'ajanda' geçen tablolar =="
$liste | Where-Object { $_ -match '(?i)durusma|uyap|ajanda' } | ForEach-Object { S ("  " + ($_ -replace '^.*TABLE DATA\s+', '')) }

# Tüm veriyi akış hâlinde tara: esas no'lardan biri ya da eski kimlik geçen satırları tablo/sütun adıyla yaz
$psi = New-Object Diagnostics.ProcessStartInfo $PgRestore
$psi.Arguments = "-a `"$($yedek.FullName)`""
$psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
$psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
$psi.StandardOutputEncoding = [Text.Encoding]::UTF8
$p = [Diagnostics.Process]::Start($psi); $hata = $p.StandardError.ReadToEndAsync()
$tab = $null; $sut = $null
$davaId = @{}       # davalar.iddavalar -> dosyano
$durusma = New-Object Collections.Generic.List[object]
$esasSet = @{}; foreach ($e in $ESASLAR) { $esasSet[$e] = 1 }
S "`n== Esas no'lardan biri geçen satırlar (tablo: sütun=değer; uzun metinler kısaltıldı) =="
while ($null -ne ($l = $p.StandardOutput.ReadLine())) {
  if ($l.StartsWith('COPY ')) { $tab = $l.Split(' ')[1]; $sut = ($l -replace '^COPY \S+ \((.*)\) FROM stdin;$', '$1') -split ', '; continue }
  if ($l -eq '\.') { $tab = $null; continue }
  if (-not $tab) { continue }
  $v = $l.Split("`t")
  if ($tab -eq 'public.durusmalar') {
    $o = [ordered]@{}; for ($i = 0; $i -lt $sut.Count; $i++) { $o[$sut[$i]] = $v[$i] }
    $durusma.Add($o)
    if ($o.iddurusmalar -eq $ESKI_ID) { S ("  [durusmalar] eski kimlik $ESKI_ID hâlâ var: " + (($o.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ' | ')) }
    continue
  }
  $hit = $false
  for ($i = 0; $i -lt $v.Count; $i++) { $t = $v[$i].Trim(); if ($esasSet.ContainsKey($t) -or ($t -match '^(\d{4}/\d+)\b' -and $esasSet.ContainsKey($Matches[1]))) { $hit = $true; break } }
  if (-not $hit) { continue }
  if ($tab -eq 'public.davalar') { $davaId[$v[[array]::IndexOf($sut, 'iddavalar')]] = $v[[array]::IndexOf($sut, 'dosyano')] }
  $alanlar = for ($i = 0; $i -lt $sut.Count; $i++) {
    if ($sut[$i] -match '(?i)^id|tarih|saat|dosyano|mahkeme|daire|arsiv|sil|aktif|durum|kapan|tur$') { $x = $v[$i]; if ($x.Length -gt 60) { $x = $x.Substring(0, 60) + '…' }; "$($sut[$i])=$x" }
  }
  S ("  [$tab] " + ($alanlar -join ' | '))
}
$p.WaitForExit()
if ($p.ExitCode -ne 0) { S "pg_restore uyarısı/hatası: $($hata.Result)" }

S "`n== Bu davaların bugünden sonraki duruşmaları (durusmalar tablosunda) =="
foreach ($o in $durusma) {
  if ($davaId.ContainsKey($o.iddavalar) -and $o.tarih -ge $bugun) {
    $a = ($o.GetEnumerator() | Where-Object { $_.Key -ne 'aciklama' } | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ' | '
    S "  $($davaId[$o.iddavalar]) → $a"
  }
}
S "`n== durusmalar sütunları: $(($durusma | Select-Object -First 1).Keys -join ', ')"
S "== durusmalar satır sayısı: $($durusma.Count); yarın tarihli:$(($durusma | Where-Object { $_.tarih -like (Get-Date).AddDays(1).ToString('yyyy-MM-dd') + '*' }).Count)"
$out | Set-Content $Cikti -Encoding UTF8
Write-Output "`nSonuç Masaüstünde: $Cikti"
