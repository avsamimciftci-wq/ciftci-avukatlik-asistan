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
  Kaynaklar (kaynak_id öneki):
    d  duruşmalar                    a  ajanda (duruşmaya, nota, göreve bağlı olmayanlar)
    n  hatırlatmalı notlar (icra/dava) g  görevler (duyurular, yapılmamış)
    t  icra takibi düşme tarihi       h  haciz düşme tarihi
    b  tebligat kesinleşme tarihi     y  taahhüt ödeme günü (ödenmemiş)
    s  zabıt/tensip/karar/rapordan çıkarılan süre (sure_cikar.js, bu makinede okunur)
  Arşivdeki icra dosyalarının kayıtları gönderilmez. Tutar, borçlu/karşı taraf, T.C. no, adres gönderilmez.
#>
param([switch]$Kuru, [string]$Klasor = "$env:ProgramData\IcraProfAktarim",
      [string]$PgRestore = 'C:\Program Files\PostgreSQL\9.5\bin\pg_restore.exe')

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$gunluk = Join-Path $Klasor 'gunluk.txt'
$pgr = $PgRestore

function Yaz([string]$m) {
  $s = "{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $m
  Write-Output $s
  if (-not $Kuru) { Add-Content -Path $gunluk -Value $s -Encoding UTF8 }
}
# Yalnızca YAZAN bir program varsa açık sayılır; yedeği okuyan başka program eski yedeğe dönülmesine yol açmasın
function Acik([string]$yol) {
  try { $f = [IO.File]::Open($yol, 'Open', 'Read', 'Read'); $f.Close(); return $false } catch { return $true }
}
# COPY metin biçimindeki kaçışları çöz
function Coz([string]$s) {
  if ($s -eq '\N') { return '' }   # null değil: $tablo[$null] PowerShell'de hata verir (ör. davaya bağlı notta idtakipler boş)
  if ($s.IndexOf('\') -lt 0) { return $s }
  return [regex]::Replace($s, '\\(.)', { param($m) switch -CaseSensitive ($m.Groups[1].Value) { 't' { "`t" } 'n' { "`n" } 'r' { "`r" } default { $m.Groups[1].Value } } })
}
function Kisalt([string]$s, [int]$n) { if (-not $s) { return '' }; $s = ($s -replace '\s+', ' ').Trim(); if ($s.Length -gt $n) { $s.Substring(0, $n) } else { $s } }

# Okunacak tablolar ve YALNIZCA tutulacak sütunlar
$ISTENEN = [ordered]@{
  'public.durusmalar'          = 'iddurusmalar', 'iddavalar', 'tarih', 'saat', 'aciklama', 'arakarar'
  'public.ajanda'              = 'idajanda', 'tumgun', 'konu', 'yer', 'baslamatarihi', 'iddurusmalar', 'ekleyenkulid', 'idnotlar', 'idduyurular'
  'public.davalar'             = 'iddavalar', 'mahkemesi', 'dosyano'
  'public.davalarmuvekkiller'  = 'idmuvekkiller', 'iddavalar'
  'public.muvekkiller'         = 'idmuvekkiller', 'ad', 'soyad'
  'public.davalarkullanicilar' = 'idkullanicilar', 'iddavalar'
  'public.kullanicilar'        = 'idkullanicilar', 'kuladsoyad', 'kulusername'
  'public.takipler'            = 'idtakipler', 'icradairesi', 'dosyano', 'dusmetarihi', 'arsiv', 'arsiv2'
  'public.takiplermuvekkiller' = 'idmuvekkiller', 'idtakipler'
  'public.takiplerkullanicilar'= 'idkullanicilar', 'idtakipler'
  'public.notlar'              = 'idnotlar', 'idtakipler', 'iddavalar', 'icerik', 'hatirlat', 'hatirlattarih', 'kulusername'
  'public.duyurular'           = 'idduyurular', 'idalankullanici', 'iddavalar', 'idtakipler', 'baslamatarihi', 'bitistarihi', 'duyuru', 'gorev', 'yapildi', 'reddedildi'
  'public.hacizler'            = 'idhacizler', 'idtakipler', 'tur', 'dusmetarihi'
  'public.tebligatlar'         = 'idtebligatlar', 'idtakipler', 'tebligattarih', 'itiraz', 'kesinlesmegun'
  'public.taahutler'           = 'idtaahutler', 'idtakipler', 'tarih', 'hatirlat', 'odendi'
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
  if ($yas -gt 4) { Yaz ("UYARI: En yeni yedek {0:N0} gün önce alınmış ({1}); İcra Profesörü'nün 3 günlük yedek düzenini kontrol edin." -f $yas, $yedek.Name) }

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
  $kulAd = @{}; foreach ($x in $D['public.kullanicilar']) { if ($x.kulusername) { $kulAd[$x.kulusername] = $x.kuladsoyad } }
  $takip = @{}; foreach ($x in $D['public.takipler']) { $takip[$x.idtakipler] = $x }
  $takipMuv = @{}
  foreach ($x in ($D['public.takiplermuvekkiller'] | Sort-Object { [int]$_.idmuvekkiller })) {
    $ad = $muv[$x.idmuvekkiller]; if (-not $ad) { continue }
    if ($takipMuv.ContainsKey($x.idtakipler)) { $takipMuv[$x.idtakipler] += ", $ad" } else { $takipMuv[$x.idtakipler] = $ad }
  }
  $takipKul = @{}; foreach ($x in $D['public.takiplerkullanicilar']) { if (-not $takipKul.ContainsKey($x.idtakipler)) { $takipKul[$x.idtakipler] = $kul[$x.idkullanicilar] } }
  function Bos($v) { return (-not $v -or $v -eq '0') }
  function Arsivde($idt) { $t = $takip[$idt]; return ($t -and ($t.arsiv -eq 't' -or $t.arsiv2 -eq 't')) }
  # Bir icra takibine ya da davaya bağlı kaydın dosya bilgileri (yalnızca takvim alanları)
  function Dosya($idt, $idd) {
    if (-not (Bos $idt) -and $takip[$idt]) {
      $t = $takip[$idt]
      return @{ mahkeme = Kisalt $t.icradairesi 160; esas_no = Kisalt $t.dosyano 60; muvekkil = Kisalt $takipMuv[$idt] 160; sorumlu = Kisalt $takipKul[$idt] 100 }
    }
    if (-not (Bos $idd) -and $dava[$idd]) {
      $dv = $dava[$idd]
      return @{ mahkeme = Kisalt $dv.mahkemesi 160; esas_no = Kisalt $dv.dosyano 60; muvekkil = Kisalt $davaMuv[$idd] 160; sorumlu = Kisalt $davaKul[$idd] 100 }
    }
    return @{ mahkeme = ''; esas_no = ''; muvekkil = ''; sorumlu = '' }
  }
  function TurBul([string]$s, [string]$varsayilan) {
    if ($s -match '(?i)keşif|kesif') { 'kesif' } elseif ($s -match '(?i)kesin s[üu]re|s[üu]re (bitimi|sonu)|son g[üu]n') { 'kesin_sure' } else { $varsayilan }
  }
  function Ekle([string]$kid, [string]$tur, [string]$tarih, $saat, $dosya, [string]$konu, [string]$sorumluYedek) {
    $kayitlar.Add([ordered]@{
      kaynak_id = $kid; tur = $tur; tarih = $tarih; saat = $saat
      mahkeme = $dosya.mahkeme; esas_no = $dosya.esas_no; muvekkil = $dosya.muvekkil; konu = Kisalt $konu 300
      sorumlu = $(if ($dosya.sorumlu) { $dosya.sorumlu } else { Kisalt $sorumluYedek 100 })
    })
  }
  function Aralikta([string]$t) { return ($t -and $t.Length -ge 10 -and $t.Substring(0, 10) -ge $bas -and $t.Substring(0, 10) -le $bit) }

  $kayitlar = New-Object Collections.Generic.List[object]
  foreach ($x in $D['public.durusmalar']) {
    if (-not $x.tarih -or $x.tarih -lt $bas -or $x.tarih -gt $bit) { continue }
    $dv = $dava[$x.iddavalar]; $acik = Kisalt $x.aciklama 300   # $d değil: PowerShell'de $d ile $D aynı değişkendir
    $kayitlar.Add([ordered]@{
      kaynak_id = "d:$($x.iddurusmalar)"
      # Meşe'de seçilen tür (Duruşma / Keşif / Ön İnceleme / Arabuluculuk…) 'arakarar' sütununda durur
      tur       = $(if ($x.arakarar -match '^\s*ke[şs][iİıI]f' -or $acik -match 'ke[şs][iİıI]f') { 'kesif' } elseif ($x.arakarar -match '^\s*(arabuluculuk|toplant)') { 'toplanti' } else { 'durusma' })
      tarih     = $x.tarih
      saat      = $(if ($x.saat) { $x.saat.Substring(0, 5) } else { $null })
      mahkeme   = Kisalt $dv.mahkemesi 160
      esas_no   = Kisalt $dv.dosyano 60
      muvekkil  = Kisalt $davaMuv[$x.iddavalar] 160
      # Uygulama arabuluculuğu konusundan tanıyıp ayrı renkte gösterir
      konu      = $(if ($x.arakarar -match '^\s*arabuluculuk' -and $acik -notmatch 'arabuluculuk') { Kisalt ('Arabuluculuk' + $(if ($acik) { " · $acik" })) 300 } else { $acik })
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
  # Ajandada zaten bulunan not ve görevler ikinci kez gönderilmez
  $ajNot = @{}; $ajGorev = @{}
  foreach ($x in $D['public.ajanda']) {
    if (-not (Bos $x.idnotlar)) { $ajNot[$x.idnotlar] = 1 }
    if (-not (Bos $x.idduyurular)) { $ajGorev[$x.idduyurular] = 1 }
  }

  # n: Hatırlatma tarihi verilmiş notlar (icra ve dava dosyalarında "süre", "yapılacak iş" notları)
  foreach ($x in $D['public.notlar']) {
    if ($x.hatirlat -ne 't' -or -not (Aralikta $x.hatirlattarih) -or $ajNot[$x.idnotlar] -or (Arsivde $x.idtakipler)) { continue }
    $konu = Kisalt $x.icerik 300
    Ekle "n:$($x.idnotlar)" (TurBul $konu 'diger') $x.hatirlattarih.Substring(0, 10) $null (Dosya $x.idtakipler $x.iddavalar) $konu $kulAd[$x.kulusername]
  }
  # g: Görev olarak verilmiş, yapılmamış ve reddedilmemiş duyurular (son gün = bitiş, yoksa başlama tarihi)
  foreach ($x in $D['public.duyurular']) {
    if ($x.gorev -ne 't' -or $x.yapildi -eq 't' -or $x.reddedildi -eq 't' -or $ajGorev[$x.idduyurular] -or (Arsivde $x.idtakipler)) { continue }
    $t = if ($x.bitistarihi) { $x.bitistarihi } else { $x.baslamatarihi }
    if (-not (Aralikta $t)) { continue }
    $konu = Kisalt $x.duyuru 300
    $saat = if ($t.Length -ge 16 -and $t.Substring(11, 5) -ne '00:00') { $t.Substring(11, 5) } else { $null }
    Ekle "g:$($x.idduyurular)" (TurBul $konu 'diger') $t.Substring(0, 10) $saat (Dosya $x.idtakipler $x.iddavalar) $konu $kul[$x.idalankullanici]
  }
  # t: Arşivde olmayan icra takiplerinin düşme tarihi
  foreach ($x in $D['public.takipler']) {
    if ((Arsivde $x.idtakipler) -or -not (Aralikta $x.dusmetarihi)) { continue }
    Ekle "t:$($x.idtakipler)" 'kesin_sure' $x.dusmetarihi $null (Dosya $x.idtakipler $null) 'İcra takibinin düşme tarihi (işlem yapılmazsa dosya düşer)' ''
  }
  # h: Haciz düşme tarihi
  foreach ($x in $D['public.hacizler']) {
    if ((Arsivde $x.idtakipler) -or -not (Aralikta $x.dusmetarihi)) { continue }
    $neyi = Kisalt $x.tur 40
    Ekle "h:$($x.idhacizler)" 'kesin_sure' $x.dusmetarihi $null (Dosya $x.idtakipler $null) ("Haciz düşme tarihi" + $(if ($neyi) { " ($neyi)" } else { '' })) ''
  }
  # b: Tebligat kesinleşme tarihi = tebliğ tarihi + kesinleşme günü (itiraz edilmemişse)
  foreach ($x in $D['public.tebligatlar']) {
    if (-not $x.tebligattarih -or $x.itiraz -eq 't' -or (Bos $x.kesinlesmegun) -or (Arsivde $x.idtakipler)) { continue }
    $kes = ([datetime]::ParseExact($x.tebligattarih.Substring(0, 10), 'yyyy-MM-dd', $null)).AddDays([int]$x.kesinlesmegun).ToString('yyyy-MM-dd')
    if (-not (Aralikta $kes)) { continue }
    Ekle "b:$($x.idtebligatlar)" 'kesin_sure' $kes $null (Dosya $x.idtakipler $null) "Tebligat kesinleşme tarihi ($($x.kesinlesmegun) gün; tebliğ $($x.tebligattarih.Substring(0, 10)))" ''
  }
  # y: Ödenmemiş taahhüt ödeme günleri (tutar gönderilmez)
  foreach ($x in $D['public.taahutler']) {
    if ($x.hatirlat -ne 't' -or $x.odendi -eq 't' -or (Arsivde $x.idtakipler) -or -not (Aralikta $x.tarih)) { continue }
    Ekle "y:$($x.idtaahutler)" 'diger' $x.tarih.Substring(0, 10) $null (Dosya $x.idtakipler $null) 'Taahhüt ödeme günü' ''
  }
  # s: Zabıt, tensip, ara karar, karar ve raporlardan çıkarılan süreler (sure_cikar.js; belge metni gönderilmez)
  $sureYol = Join-Path $Klasor 'sureler.json'; $node = 'C:\Program Files\nodejs\node.exe'
  $sureBas = if ($ayar.sure_baslangic) { $ayar.sure_baslangic } else { '2026-12-23' }   # devreye alınmadan önce dolmuş süreler gönderilmez
  $betik = Join-Path $PSScriptRoot 'sure_cikar.js'
  if ((Test-Path $node) -and (Test-Path $betik)) {
    $eskiTercih = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $c = & $node $betik $yedek.FullName $sureYol 2>&1 | ForEach-Object { "$_" }; $kod = $LASTEXITCODE
    $ErrorActionPreference = $eskiTercih
    Yaz ("Süre taraması: " + $(if ($kod) { "UYARI, tamamlanamadı (önceki sonuçlar kullanıldı): " } else { '' }) + ($c -join ' '))
  } else { Yaz 'UYARI: Süre taraması yapılamadı (Node ya da sure_cikar.js yok).' }
  if (Test-Path $sureYol) {
    $gorulenSure = @{}
    foreach ($b in ((Get-Content $sureYol -Raw -Encoding UTF8 | ConvertFrom-Json).belgeler.PSObject.Properties | Sort-Object { [long]$_.Name })) {
      $n = 0; $v = $b.Value
      foreach ($q in @($v.sureler)) {
        $n++; if (-not $q -or $n -gt 99) { continue }
        if ($q.son -lt $sureBas -or -not (Aralikta $q.son)) { continue }
        $tek = "$($v.dava)|$($q.konu)|$($q.son)|$($q.taraf)"; if ($gorulenSure[$tek]) { continue }; $gorulenSure[$tek] = 1
        $ad = if ($q.konu -eq 'Verilen süre') { 'Verilen süre (konusuna belgeden bakın)' } else { $q.konu }
        $kime = switch ($q.taraf) { 'davacı' { ', davacıya' } 'davalı' { ', davalıya' } 'taraflar' { ', taraflara' } default { '' } }
        $not = if ($q.baslangic -eq 'teblig') { 'En erken son gün; tebliğ tarihine göre kontrol edin' } else { 'Kontrol edin' }
        if ($q.adliTatil) { $not += '; adli tatil uzaması olabilir' }
        if ($q.takvimEksik) { $not += '; bayram tatilleri hesaba katılmadı' }
        $bt = ([datetime]::ParseExact($v.tarih, 'yyyy-MM-dd', $null)).ToString('dd.MM.yyyy')
        Ekle ("s:{0}{1:00}" -f $b.Name, $n) 'kesin_sure' $q.son $null (Dosya $null "$($v.dava)") ("{0}: {1}{2}{3} · {4} {5} · {6}" -f $ad, $q.sure, $(if ($q.kesin) { ' kesin' } else { '' }), $kime, $v.belge, $bt, $not) ''
      }
    }
  }
  $D = $null; [GC]::Collect()

  if ($Kuru) {
    Write-Output "Yedek: $($yedek.Name)   Aralık: $bas – $bit"
    $kayitlar | ForEach-Object { [pscustomobject]$_ } | Group-Object tur | ForEach-Object { Write-Output ("  {0,-12} {1}" -f $_.Name, $_.Count) }
    $KAD = @{ d = 'duruşma'; a = 'ajanda'; n = 'hatırlatmalı not'; g = 'görev'; t = 'takip düşme'; h = 'haciz düşme'; b = 'tebligat kesinleşme'; y = 'taahhüt'; s = 'belgeden süre' }
    Write-Output "  Kaynak dağılımı:"
    $kayitlar | ForEach-Object { $_.kaynak_id.Substring(0, 1) } | Group-Object | Sort-Object Count -Descending |
      ForEach-Object { Write-Output ("    {0,-22} {1}" -f $KAD[$_.Name], $_.Count) }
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
