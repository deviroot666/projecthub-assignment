# start-server.ps1 로 띄운 QA 서버를 종료하고 임시 폴더(사본·DB)를 지운다. 사용: powershell -File stop-server.ps1 [-Port 3101]
# 자식 java(gradle·서버·스텁)까지 프로세스 트리째 종료한다(pid 파일과 해당 포트 리스너만 대상이라 다른 세션의 서버는 건드리지 않는다).
param([int]$Port = 3101)
$pidFile = Join-Path $env:TEMP "hub-qa-server-$Port.pid"
if (Test-Path $pidFile) { & taskkill /T /F /PID (Get-Content $pidFile) 2>&1 | Out-Null; Remove-Item $pidFile -ErrorAction SilentlyContinue }
foreach ($c in (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) { & taskkill /T /F /PID $c.OwningProcess 2>&1 | Out-Null }
Start-Sleep 2
foreach ($n in 'hub-qa-server', 'hub-qa-server-mock', 'hub-qa-server-stub') { Remove-Item -Recurse -Force (Join-Path $env:TEMP ($n + $env:QA_TAG)) -ErrorAction SilentlyContinue }
Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA ('hub-qa-llm-work' + $env:QA_TAG)) -ErrorAction SilentlyContinue
Write-Output 'STOPPED'
