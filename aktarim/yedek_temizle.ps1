<#
  D:\MeseYedek: yeni yedek tamamlanıp sağlam görünüyorsa önceki İcra Profesörü yedeklerini siler.
  Yalnızca "MeseIcra_Yedek_*.backup" adlı dosyalara dokunur; en yeni $Tut adedi her zaman kalır.
  Silme yapılmadan önce en yeni yedek için şunlar aranır:
    - yazımı bitmiş olmalı (son 30 dakikada değişmemiş ve başka program tarafından açık değil),
    - boyutu bir önceki yedeğin en az %95'i olmalı (yarım kalmış yedeği ayırmak için),
    - pg_restore içindekiler listesini okuyabilmeli (dosya bozuk değil).
  Bunlardan biri tutmazsa hiçbir şey silinmez, günlüğe yazılır.
  Kullanım: yedek_temizle.ps1 [-Kuru]   (-Kuru: silinecekleri yalnızca gösterir)
#>
param([switch]$Kuru, [string]$Klasor = 'D:\MeseYedek', [int]$Tut = 1,
      [string]$Gunluk = "$env:ProgramData\IcraProfAktarim\yedek_temizlik.txt")

$ErrorActionPreference = 'Stop'
function Yaz([string]$m) {
  $s = "{0:yyyy-MM-dd HH:mm:ss}  {1}{2}" -f (Get-Date), $(if ($Kuru) { '[KURU] ' } else { '' }), $m
  Write-Output $s
  if (-not $Kuru) { New-Item -ItemType Directory -Force (Split-Path $Gunluk) | Out-Null; Add-Content $Gunluk $s -Encoding UTF8 }
}
function Acik([string]$yol) {
  try { $f = [IO.File]::Open($yol, 'Open', 'Read', 'None'); $f.Close(); return $false } catch { return $true }
}

try {
  if ($Tut -lt 1) { throw "En az bir yedek kalmalı." }
  $yedekler = @(Get-ChildItem $Klasor -File -Filter 'MeseIcra_Yedek_*.backup' | Sort-Object Name -Descending)
  if ($yedekler.Count -le $Tut) { Yaz "Silinecek eski yedek yok ($($yedekler.Count) yedek var)."; return }

  $yeni = $yedekler[0]; $onceki = $yedekler[1]
  if ($yeni.LastWriteTime -gt (Get-Date).AddMinutes(-30) -or (Acik $yeni.FullName)) {
    Yaz "En yeni yedek ($($yeni.Name)) hâlâ yazılıyor olabilir; bu sefer bir şey silinmedi."; return
  }
  if ($yeni.Length -lt 0.95 * $onceki.Length) {
    Yaz ("UYARI: En yeni yedek ({0}, {1:N1} GB) öncekinden ({2:N1} GB) belirgin küçük; yarım kalmış olabilir. Hiçbir şey silinmedi." -f `
      $yeni.Name, ($yeni.Length / 1GB), ($onceki.Length / 1GB)); exit 2
  }
  $pgr = 'C:\Program Files\PostgreSQL\9.5\bin\pg_restore.exe'
  $toc = @(& $pgr -l $yeni.FullName 2>$null)
  if ($LASTEXITCODE -ne 0 -or $toc.Count -lt 500) {
    Yaz "UYARI: En yeni yedek ($($yeni.Name)) okunamadı (pg_restore). Hiçbir şey silinmedi."; exit 2
  }

  foreach ($y in ($yedekler | Select-Object -Skip $Tut)) {
    if (-not $Kuru) { Remove-Item -LiteralPath $y.FullName -Force }
    Yaz ("Silindi: {0} ({1:N1} GB) — kalan en yeni: {2}" -f $y.Name, ($y.Length / 1GB), $yeni.Name)
  }
} catch {
  Yaz "HATA: $($_.Exception.Message)"; exit 1
}
