# HakYapı Tedarik sunucusunu Windows açılışında, kimse oturum açmasa bile başlatır.
# Otomatik-Baslatmayi-Ac.bat tarafından yönetici olarak çalıştırılır.
param([switch]$Kaldir)
$ErrorActionPreference = 'Stop'
$ad = 'HakYapi Tedarik Sunucusu'
$kural = 'HakYapi Tedarik 3000'

# Eski adla (Sistek Tedarik) kurulmuş görev ve güvenlik duvarı kuralını temizle; iki görev aynı portta çakışmasın
Stop-ScheduledTask -TaskName 'Sistek Tedarik Sunucusu' -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'Sistek Tedarik Sunucusu' -Confirm:$false -ErrorAction SilentlyContinue
Remove-NetFirewallRule -DisplayName 'Sistek Tedarik 3000' -ErrorAction SilentlyContinue

if ($Kaldir) {
  Stop-ScheduledTask -TaskName $ad -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $ad -Confirm:$false -ErrorAction SilentlyContinue
  Remove-NetFirewallRule -DisplayName $kural -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*sunucu.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  Write-Host "`nOtomatik başlatma kaldırıldı, sunucu durduruldu." -ForegroundColor Green
  return
}

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$bat = Join-Path $dir 'sunucu-arka-plan.bat'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js bulunamadı. Önce https://nodejs.org adresinden kurun.' }

$action    = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$bat`"" -WorkingDirectory $dir
$trigger   = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$settings  = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 `
             -RestartInterval (New-TimeSpan -Minutes 1) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName $ad -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null

Remove-NetFirewallRule -DisplayName $kural -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName $kural -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 -Profile Private,Domain | Out-Null

# Elle açılmış sunucu varsa kapat, görevi başlat
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*sunucu.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-ScheduledTask -TaskName $ad
Start-Sleep -Seconds 3

$calisiyor = $false
try { $calisiyor = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 'http://localhost:3000/api/surum').StatusCode -eq 200 } catch {}
Write-Host ''
if ($calisiyor) { Write-Host 'Tamam: sunucu arka planda çalışıyor ve bilgisayar her açıldığında kendiliğinden başlayacak.' -ForegroundColor Green }
else { Write-Host "Görev kuruldu ama sunucu henüz cevap vermedi. Kayıt dosyasına bakın: $dir\sunucu-veri\sunucu.log" -ForegroundColor Yellow }
Write-Host "Ofisten adres: http://$($env:COMPUTERNAME):3000"
$genel = Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Public'
if ($genel) {
  Write-Host "`nUYARI: '$($genel.Name -join ', ')' ağı 'Genel' olarak ayarlı; diğer bilgisayarlar bağlanamaz." -ForegroundColor Yellow
  Write-Host "Ayarlar > Ağ ve İnternet > (bağlantınız) > Ağ profili türü: 'Özel' yapın." -ForegroundColor Yellow
}
