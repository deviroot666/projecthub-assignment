# stop-server-only 후 같은 임시 DB로 다시 기동 (재시작 후 데이터 유지·로그인 제한 초기화 확인용). 창 없이(Hidden) 실행.
param([int]$Port = 3101, [string]$WorkName = 'hub-qa-server')
$env:PAAP_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\paap')).Path   # 임시 사본 빌드가 PAAP 규칙 원본을 찾게 한다(backend/build.gradle)
$env:DB_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\db')).Path   # db/schema.sql 원본 위치(임시 사본 빌드용)
$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'stop-server-only.ps1') -Port $Port | Out-Null
Start-Sleep 2
$jdk = if ($env:QA_JDK) { $env:QA_JDK } elseif ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot' }
$work = Join-Path $env:TEMP $WorkName
$index = Join-Path $PSScriptRoot '..\frontend\dist\index.html' | Resolve-Path
$env:JAVA_HOME = $jdk; $env:PORT = "$Port"; $env:SPRING_PROFILES_ACTIVE = "h2"; $env:DB_FILE = (Join-Path $work 'qa-db\apphub'); $env:INDEX_FILE = "$index"
$outLog = Join-Path $work 'server2.log'; $errLog = Join-Path $work 'server2.err.log'
$proc = Start-Process cmd -ArgumentList '/c', '.\gradlew.bat bootRun --no-daemon -q' -WorkingDirectory $work -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru -WindowStyle Hidden
Set-Content -Path (Join-Path $env:TEMP "hub-qa-server-$Port.pid") -Value $proc.Id
for ($i = 0; $i -lt 90; $i++) { Start-Sleep 2; try { $r = Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 2; if ($r.status -eq 'ok') { Write-Output 'READY'; exit 0 } } catch {} }
Write-Error "재기동 실패: $outLog"
