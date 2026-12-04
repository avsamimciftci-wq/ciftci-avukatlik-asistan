<#
  İcra Profesörü → Büro Asistanı takvim aktarımı (yedekten).
  D:\MeseYedek içindeki en yeni TAMAMLANMIŞ yedeği yalnızca okur (pg_restore, veritabanına bağlanmaz,
  şifre gerekmez), son 30 gün + önümüzdeki ~6 ayın duruşma kayıtlarını Büro Asistanı sunucusuna
  (takvim_aktar) gönderir. Gerekli birkaç tablo diske yazılmadan akış hâlinde okunur; bellekte yalnızca
  takvim alanları (tarih, saat, mahkeme, esas no, müvekkil adı, sorumlu, kısa açıklama) tutulur.

  Kullanım:
    icraprof_aktar.ps1         → aktar
    icraprof_aktar.ps1 -Kuru   → göndermeden özet ve ilk birkaç kaydı göster
  Ayarlar: C:\ProgramData\IcraProfAktarim\ayar.json (2_kurulum.ps1 oluşturur; depoya girmez)
#>
param([switch]$Kuru, [string]$Klasor = "$env:ProgramData\IcraProfAktarim")

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$gunluk = Join-Path $Klasor 'gunluk.txt'
$pgr = 'C:\Program Files\PostgreSQL\9.5\bin\pg_restore.exe'

function Yaz([string]$m) {
  $s = "{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $m
  Write-Output $s
  if (-not $Kuru) { Add-Content -Path $gunluk -Value $s -Encoding UTF8 }
}
function Acik([string]$yol) {
  try { $f = [IO.File]::Open($yol, 'Open', 'Read', 'None'); $f.Close(); return $false } catch { return $true }
}
# COPY metin biçimindeki kaçışları çöz
function Coz([string]$s) {
  if ($s -eq '\N') { return $null }
  if ($s.IndexOf('\') -lt 0) { return $s }
  return [regex]::Replace($s, '\\(.)', { param($m) switch -CaseSensitive ($m.Groups[1].Value) { 't' { "`t" } 'n' { "`n" } 'r' { "`r" } default { $m.Groups[1].Value } } })
}
function Kisalt([string]$s, [int]$n) { if (-not $s) { return '' }; $s = ($s -replace '\s+', ' ').Trim(); if ($s.Length -gt $n) { $s.Substring(0, $n) } else { $s } }

# Okunacak tablolar ve YALNIZCA tutulacak sütunlar
$ISTENEN = [ordered]@{
  'public.durusmalar'          = 'iddurusmalar', 'iddavalar', 'tarih', 'saat', 'aciklama'
  'public.ajanda'              = 'idajanda', 'tumgun', 'konu', 'yer', 'baslamatarihi', 'iddurusmalar', 'ekleyenkulid'
  'public.davalar'             = 'iddavalar', 'mahkemesi', 'dosyano'
  'public.davalarmuvekkiller'  = 'idmuvekkiller', 'iddavalar'
  'public.muvekkiller'         = 'idmuvekkiller', 'ad', 'soyad'
  'public.davalarkullanicilar' = 'idkullanicilar', 'iddavalar'
  'public.kullanicilar'        = 'idkullanicilar', 'kuladsoyad'
}

function Yedekten-Oku([string]$yedek) {
  $D = @{}; foreach ($t in $ISTENEN.Keys) { $D[$t] = New-Object Collections.Generic.List[object] }
  $psi = New-Object Diagnostics.ProcessStartInfo $pgr
  $psi.Arguments = '-a ' + (($ISTENEN.Keys | ForEach-Object { '-t ' + $_.Split('.')[1] }) -join ' ') + " `"$yedek`""
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi)
  $hataOku = $p.StandardError.ReadToEndAsync()
  $tab = $null; $idx = $null; $adlar = $null; $parca = 0
  while ($null -ne ($l = $p.StandardOutput.ReadLine())) {
    if ($l.StartsWith('COPY ')) {
      $t = $l.Split(' ')[1]
      if ($ISTENEN.Contains($t)) {
        $sut = ($l -replace '^COPY \S+ \((.*)\) FROM stdin;$', '$1') -split ', '
        $adlar = $ISTENEN[$t]; $idx = foreach ($a in $adlar) { [array]::IndexOf($sut, $a) }
        if ($idx -contains -1) { throw "$t tablosunda beklenen sütun yok (İcra Profesörü sürümü değişmiş olabilir)." }
        $parca = ($idx | Measure-Object -Maximum).Maximum + 2   # satırın yalnızca baş kısmını böl
        $tab = $t
      }
      continue
    }
    if ($l -eq '\.') { $tab = $null; continue }
    if (-not $tab) { continue }
    $v = $l.Split([char[]]@("`t"), [int]$parca)
    $o = @{}; for ($i = 0; $i -lt $adlar.Count; $i++) { $o[$adlar[$i]] = Coz $v[$idx[$i]] }
    $D[$tab].Add($o)
  }
  $p.WaitForExit()
  if ($p.ExitCode -ne 0) { throw "pg_restore hata kodu $($p.ExitCode): $($hataOku.Result)" }
  return $D
}

try {
  $ayar = Get-Content (Join-Path $Klasor 'ayar.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($a in 'aktarim_anahtari', 'api_adresi', 'anon_anahtar') { if (-not $ayar.$a) { throw "ayar.json içinde '$a' eksik." } }
  $yedekKlasor = if ($ayar.yedek_klasoru) { $ayar.yedek_klasoru } else { 'D:\MeseYedek' }
  $geri = if ($ayar.geri_gun) { [int]$ayar.geri_gun } else { 30 }
  $ileri = if ($ayar.ileri_gun) { [int]$ayar.ileri_gun } else { 183 }
  $bas = (Get-Date).AddDays(-$geri).ToString('yyyy-MM-dd')
  $bit = (Get-Date).AddDays($ileri).ToString('yyyy-MM-dd')

  # En yeni tamamlanmış yedek (yazılmakta olanı atla)
  $yedek = Get-ChildItem $yedekKlasor -File -Filter 'MeseIcra_Yedek_*.backup' | Sort-Object Name -Descending |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddMinutes(-30) -and -not (Acik $_.FullName) } | Select-Object -First 1
  if (-not $yedek) { throw "$yedekKlasor içinde tamamlanmış yedek bulunamadı." }
  $yas = ((Get-Date) - $yedek.LastWriteTime).TotalDays
  if ($yas -gt 2) { Yaz ("UYARI: En yeni yedek {0:N0} gün önce alınmış ({1}); İcra Profesörü'nün günlük yedek ayarını kontrol edin." -f $yas, $yedek.Name) }

  $D = Yedekten-Oku $yedek.FullName

  # Eşleme tabloları
  $dava = @{}; foreach ($x in $D['public.davalar']) { $dava[$x.iddavalar] = $x }
  $muv = @{}; foreach ($x in $D['public.muvekkiller']) { $muv[$x.idmuvekkiller] = (Kisalt "$($x.ad) $($x.soyad)" 80) }
  $davaMuv = @{}
  foreach ($x in ($D['public.davalarmuvekkiller'] | Sort-Object { [int]$_.idmuvekkiller })) {
    $ad = $muv[$x.idmuvekkiller]; if (-not $ad) { continue }
    if ($davaMuv.ContainsKey($x.iddavalar)) { $davaMuv[$x.iddavalar] += ", $ad" } else { $davaMuv[$x.iddavalar] = $ad }
  }
  $kul = @{}; foreach ($x in $D['public.kullanicilar']) { $kul[$x.idkullanicilar] = $x.kuladsoyad }
  $davaKul = @{}; foreach ($x in $D['public.davalarkullanicilar']) { if (-not $davaKul.ContainsKey($x.iddavalar)) { $davaKul[$x.iddavalar] = $kul[$x.idkullanicilar] } }

  $kayitlar = New-Object Collections.Generic.List[object]
  foreach ($x in $D['public.durusmalar']) {
    if (-not $x.tarih -or $x.tarih -lt $bas -or $x.tarih -gt $bit) { continue }
    $d = $dava[$x.iddavalar]; $acik = Kisalt $x.aciklama 300
    $kayitlar.Add([ordered]@{
      kaynak_id = "d:$($x.iddurusmalar)"
      tur       = $(if ($acik -match 'keşif|kesif') { 'kesif' } else { 'durusma' })
      tarih     = $x.tarih
      saat      = $(if ($x.saat) { $x.saat.Substring(0, 5) } else { $null })
      mahkeme   = Kisalt $d.mahkemesi 160
      esas_no   = Kisalt $d.dosyano 60
      muvekkil  = Kisalt $davaMuv[$x.iddavalar] 160
      konu      = $acik
      sorumlu   = Kisalt $davaKul[$x.iddavalar] 100
    })
  }
  # Ajanda: duruşmaya bağlı olmayan ve keşif / kesin süre / duruşma geçen kayıtlar (ajanda_hepsi=true ise hepsi)
  foreach ($x in $D['public.ajanda']) {
    $t = "$($x.baslamatarihi)"; if ($t.Length -lt 10) { continue }
    $tarih = $t.Substring(0, 10); if ($tarih -lt $bas -or $tarih -gt $bit) { continue }
    if ($x.iddurusmalar -and $x.iddurusmalar -ne '0') { continue }
    $konu = Kisalt $x.konu 300
    $tur = if ($konu -match 'keşif|kesif') { 'kesif' } elseif ($konu -match 'kesin s[üu]re|s[üu]re (bitimi|sonu)|son g[üu]n') { 'kesin_sure' } elseif ($konu -match 'duruşma|durusma') { 'durusma' } else { 'diger' }
    if ($tur -eq 'diger' -and -not $ayar.ajanda_hepsi) { continue }
    $kayitlar.Add([ordered]@{
      kaynak_id = "a:$($x.idajanda)"; tur = $tur; tarih = $tarih
      saat = $(if ($x.tumgun -eq 't' -or $t.Length -lt 16) { $null } else { $t.Substring(11, 5) })
      mahkeme = Kisalt $x.yer 160; esas_no = ''; muvekkil = ''; konu = $konu; sorumlu = Kisalt $kul[$x.ekleyenkulid] 100
    })
  }
  $D = $null; [GC]::Collect()

  if ($Kuru) {
    Write-Output "Yedek: $($yedek.Name)   Aralık: $bas – $bit"
    $kayitlar | ForEach-Object { [pscustomobject]$_ } | Group-Object tur | ForEach-Object { Write-Output ("  {0,-12} {1}" -f $_.Name, $_.Count) }
    Write-Output "  Sorumlu dağılımı:"
    $kayitlar | ForEach-Object { [pscustomobject]$_ } | Group-Object sorumlu | Sort-Object Count -Descending |
      ForEach-Object { Write-Output ("    {0,-28} {1}" -f $(if ($_.Name) { $_.Name } else { '(boş)' }), $_.Count) }
    Write-Output "  Bugünden itibaren ilk 5:"
    $kayitlar | ForEach-Object { [pscustomobject]$_ } | Where-Object { $_.tarih -ge (Get-Date).ToString('yyyy-MM-dd') } |
      Sort-Object tarih, saat | Select-Object -First 5 | Format-Table tarih, saat, tur, mahkeme, esas_no, sorumlu -AutoSize | Out-String -Width 200
    return
  }

  $govde = [ordered]@{ eylem = 'takvim_aktar'; aktarim = $ayar.aktarim_anahtari; bas = $bas; bit = $bit; kayitlar = $kayitlar.ToArray() }
  $json = ConvertTo-Json $govde -Depth 4 -Compress
  $basliklar = @{ apikey = $ayar.anon_anahtar; Authorization = "Bearer $($ayar.anon_anahtar)" }
  $s = Invoke-RestMethod -Method Post -Uri $ayar.api_adresi -Headers $basliklar `
    -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 180
  Yaz ("Tamam ({0}): {1} kayıt gönderildi · eklenen {2}, güncellenen {3}, iptal {4}, atlanan {5}" -f `
    $yedek.Name, $kayitlar.Count, $s.eklenen, $s.guncellenen, $s.iptal, $s.atlanan)

  if ((Get-Item $gunluk).Length -gt 1MB) { Get-Content $gunluk -Tail 2000 -Encoding UTF8 | Set-Content $gunluk -Encoding UTF8 }
} catch {
  $m = $_.Exception.Message
  if ($_.ErrorDetails.Message) { $m += ' · ' + $_.ErrorDetails.Message }
  Yaz "HATA: $m"
  exit 1
}
