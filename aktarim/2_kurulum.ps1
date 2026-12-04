<#
  İcra Profesörü yedek temizliği + takvim aktarımını bu makineye kurar.
  YÖNETİCİ olarak açılmış PowerShell'de çalıştırın:
    powershell -ExecutionPolicy Bypass -File .\2_kurulum.ps1
  Yaptıkları:
    1. C:\ProgramData\IcraProfAktarim klasörünü açar (yalnızca SYSTEM ve Yöneticiler erişir),
       yedek_temizle.ps1 ve icraprof_aktar.ps1'i oraya kopyalar.
    2. Rastgele bir AKTARIM_ANAHTARI üretir (varsa korur), ayar.json'a yazar.
    3. Görev Zamanlayıcı'ya "IcraProf Yedek ve Takvim" görevini ekler: her gün 02:00 ve 06:30'da
       (SYSTEM hesabıyla, oturum açık olmasa da) önce eski yedekleri siler, sonra takvimi aktarır.
    4. AKTARIM_ANAHTARI sırrını Supabase'e tanımlar (ilk kurulumda ya da -SirriYenile ile) ve ilk aktarımı yapar.
  Yeniden çalıştırılabilir.
#>
param([switch]$SirriYenile)
$ErrorActionPreference = 'Stop'
$ben = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $ben.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Bu betiği 'Yönetici olarak çalıştır' ile açılmış PowerShell'de çalıştırın."
}

$hedef = "$env:ProgramData\IcraProfAktarim"
New-Item -ItemType Directory -Force $hedef | Out-Null
& icacls $hedef /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'icraprof_aktar.ps1'), (Join-Path $PSScriptRoot 'yedek_temizle.ps1') $hedef -Force

$ayarYol = Join-Path $hedef 'ayar.json'
$eski = if (Test-Path $ayarYol) { Get-Content $ayarYol -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
$anahtar = if ($eski -and $eski.aktarim_anahtari) { $eski.aktarim_anahtari } else {
  $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  -join ($b | ForEach-Object { $_.ToString('x2') })
}
[ordered]@{
  aktarim_anahtari = $anahtar
  api_adresi       = 'https://zikrefifmuryndeooodd.supabase.co/functions/v1/api'
  anon_anahtar     = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inppa3JlZmlmbXVyeW5kZW9vb2RkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzODU0ODUsImV4cCI6MjExMTk2MTQ4NX0.JINKejseEgTGbIhQ7bVPsNymZiLMEwCzGRusbfBn8u0'
  yedek_klasoru    = 'D:\MeseYedek'
  ajanda_hepsi     = $true    # true: ajandadaki her kayıt gider (Kurucu Avukatın isteği, 2026-12-04: Yakın Tarihli İşler tamamen yedekten beslenir); false: yalnızca keşif/kesin süre/duruşma geçenler
  geri_gun         = 30
  ileri_gun        = 183
} | ConvertTo-Json | Set-Content $ayarYol -Encoding UTF8

# Eski görev adı (önceki sürüm) varsa kaldır
Unregister-ScheduledTask -TaskName 'IcraProf Takvim Aktarimi' -Confirm:$false -ErrorAction SilentlyContinue

$ps = 'powershell.exe'; $arg = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File'
$islemler = @(
  (New-ScheduledTaskAction -Execute $ps -Argument "$arg `"$hedef\yedek_temizle.ps1`""),
  (New-ScheduledTaskAction -Execute $ps -Argument "$arg `"$hedef\icraprof_aktar.ps1`"")
)
$tetikler = @((New-ScheduledTaskTrigger -Daily -At '02:00'), (New-ScheduledTaskTrigger -Daily -At '06:30'))
$kim = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$ayarlar = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'IcraProf Yedek ve Takvim' -Action $islemler -Trigger $tetikler -Principal $kim -Settings $ayarlar `
  -Description 'Yeni İcra Profesörü yedeği sağlamsa öncekileri siler; ardından takvimi Büro Asistanına aktarır.' -Force | Out-Null

Write-Host ""
Write-Host "Kurulum tamam. Görev: 'IcraProf Yedek ve Takvim' (her gün 02:00 ve 06:30)." -ForegroundColor Green
Write-Host "Günlükler: $hedef\yedek_temizlik.txt ve $hedef\gunluk.txt"

# Sunucu sırrı: bu kullanıcının Supabase girişiyle (npx supabase login yapılmış olmalı). Anahtar ekrana yazılmaz.
if (-not $eski -or -not $eski.aktarim_anahtari -or $SirriYenile) {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  Write-Host ""; Write-Host "Supabase'e AKTARIM_ANAHTARI tanımlanıyor..." -ForegroundColor Yellow
  & npx.cmd --yes supabase secrets set "AKTARIM_ANAHTARI=$anahtar" --project-ref zikrefifmuryndeooodd --yes | Out-Host
  if ($LASTEXITCODE -ne 0) { Write-Host "Sır tanımlanamadı. Betiği -SirriYenile ile yeniden çalıştırın." -ForegroundColor Red }
}

Write-Host ""; Write-Host "İlk aktarım yapılıyor (yaklaşık 1 dakika)..." -ForegroundColor Yellow
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$hedef\icraprof_aktar.ps1" | Out-Host
