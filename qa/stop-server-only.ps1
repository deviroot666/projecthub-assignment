# DB·사본은 남기고 서버 프로세스(트리)만 끈다 ("서버 꺼졌을 때" 시나리오용). 다시 켜려면 restart-server.ps1.
param([int]$Port = 3101)
$pidFile = Join-Path $env:TEMP "hub-qa-server-$Port.pid"
if (Test-Path $pidFile) { & taskkill /T /F /PID (Get-Content $pidFile) 2>&1 | Out-Null }
foreach ($c in (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) { & taskkill /T /F /PID $c.OwningProcess 2>&1 | Out-Null }
Write-Output 'SERVER DOWN'
