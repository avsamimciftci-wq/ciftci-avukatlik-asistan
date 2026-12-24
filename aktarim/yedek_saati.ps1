<#
  İcra Profesörü'nün yedeğini 3 günde bir, akşam 19.00-19.20 arasında başlatır (Görev Zamanlayıcı 3 günde bir 19:00'da çalıştırır).
  Meşe'nin yedek ayarında saat yoktur; sunucu programı yaklaşık 20 dakikada bir "son yedek kaç gün önce" diye bakar.
  Bu betik Meşe'nin yedek ayar dosyasında yalnızca şu üç değeri değiştirir:
    KacGundeBir   = 4       (arada kendiliğinden başlamasın; bu görev bir kez çalışmazsa Meşe ertesi gece yine yedek alır)
    KacKayittaBir = 100000  (gün içinde yeni kayıt girilince yedek alınmasın)
    Date          = 4 gün önce (sıradaki kontrolde yedek başlasın; yedek bitince Meşe bugünün tarihini yazar)
  Veritabanına ve yedek dosyalarına dokunmaz. İlk çalıştırmada özgün ayarı PostgreSqlBackup.ilk.txt olarak saklar.
    yedek_saati.ps1          → bu akşamki yedeği başlat
    yedek_saati.ps1 -GeriAl  → eski düzene dön (her gün, her yeni kayıtta)
#>
param([switch]$GeriAl, [string]$Ayar = 'C:\Program Files\Mese\IcraProfesoru\Sun\Diger\PostgreSqlBackup.txt',
      [string]$YedekKlasor = 'D:\MeseYedek', [string]$Klasor = "$env:ProgramData\IcraProfAktarim")
$ErrorActionPreference = 'Stop'
function Yaz([string]$m) {
  $s = "{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $m
  Write-Output $s; Add-Content (Join-Path $Klasor 'yedek_saati.txt') $s -Encoding UTF8
}
function Degistir([string]$x, [string]$ad, [int]$deger) {
  $r = [regex]"(<$ad>)\s*\d+\s*(</$ad>)"
  if ($r.Matches($x).Count -ne 1) { throw "Ayar dosyasında '$ad' beklenen biçimde değil; dosya değiştirilmedi." }
  return $r.Replace($x, "`${1}$deger`${2}")
}
try {
  $utf8 = New-Object Text.UTF8Encoding $false
  $x = [IO.File]::ReadAllText($Ayar, $utf8)
  $ilk = Join-Path $Klasor 'PostgreSqlBackup.ilk.txt'
  if (-not (Test-Path $ilk)) { Copy-Item $Ayar $ilk }

  if ($GeriAl) {
    $x = Degistir (Degistir $x 'KacGundeBir' 1) 'KacKayittaBir' 1
  } else {
    $son = Get-ChildItem $YedekKlasor -File -Filter 'MeseIcra_Yedek_*.backup' | Sort-Object Name -Descending | Select-Object -First 1
    if ($son) {
      Yaz "En yeni yedek: $($son.Name), bitiş $($son.LastWriteTime.ToString('yyyy-MM-dd HH:mm'))"
      if ($son.LastWriteTime -gt (Get-Date).AddMinutes(-10)) { Yaz 'Şu anda yedek alınıyor; ayar değiştirilmedi.'; return }
    }
    $g = (Get-Date).Date.AddDays(-4)
    $x = Degistir (Degistir $x 'KacGundeBir' 4) 'KacKayittaBir' 100000
    $x = Degistir (Degistir (Degistir $x 'Year' $g.Year) 'Month' $g.Month) 'Day' $g.Day
  }
  [xml]$x | Out-Null   # bozuk dosya yazma
  [IO.File]::WriteAllText($Ayar, $x, $utf8)
  Yaz $(if ($GeriAl) { 'Eski yedek düzenine dönüldü.' } else { 'Yedek istendi; Meşe 20 dakika içinde başlamalı.' })
} catch { Yaz "HATA: $($_.Exception.Message)"; exit 1 }
