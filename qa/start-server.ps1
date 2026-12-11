# QA용 임시 서버 기동. backend/ 폴더는 읽기만 하고, 사본을 임시 폴더에 만들어 거기서 bootRun 한다.
# 사용: powershell -File start-server.ps1 [-Port 3101]
# 끝나면 stop-server.ps1 로 종료 + 임시 폴더 삭제.
param([int]$Port = 3101, [switch]$Mock, [int]$MockPort = 3199, [switch]$Stub, [switch]$Admin)
$env:PAAP_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\paap')).Path   # 임시 사본 빌드가 PAAP 규칙 원본을 찾게 한다(backend/build.gradle)
$env:DB_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\db')).Path   # db/schema.sql 원본 위치(임시 사본 빌드용)
$ErrorActionPreference = 'Stop'
$jdk = if ($env:QA_JDK) { $env:QA_JDK } elseif ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot' }   # 이 PC 는 JDK 17(JAVA_HOME). 필요하면 QA_JDK 로 지정
$src = Join-Path $PSScriptRoot '..\backend' | Resolve-Path
$index = Join-Path $PSScriptRoot '..\frontend\dist\index.html' | Resolve-Path
$work = Join-Path $env:TEMP ($(if ($Mock) { 'hub-qa-server-mock' } elseif ($Stub) { 'hub-qa-server-stub' } else { 'hub-qa-server' }) + $env:QA_TAG)
if (-not $env:QA_NOCOPY) { if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory $work | Out-Null
Get-ChildItem $src -Force | Where-Object { $_.Name -notin 'build', 'data', '.gradle', 'bin' } | Copy-Item -Destination $work -Recurse -Force }   # robocopy 는 콘솔 없는 자식 프로세스에서 아무것도 복사하지 않는 일이 있어 Copy-Item 을 쓴다
# 이 PC 에는 JDK 21 만 있어서, 사본의 build.gradle 이 Java 17 툴체인을 요구하면 21 로 바꾼다(원본 backend/ 는 그대로).
$bg = Join-Path $work 'build.gradle'; if ((Test-Path $bg) -and -not (Test-Path 'C:\Program Files\Eclipse Adoptium\jdk-17*')) { $bt = [System.IO.File]::ReadAllText($bg); $bt2 = $bt.Replace('JavaLanguageVersion.of(17)', 'JavaLanguageVersion.of(21)'); if ($bt2 -ne $bt) { [System.IO.File]::WriteAllText($bg, $bt2, (New-Object System.Text.UTF8Encoding($false))) } }
if ($Mock) {
  # 모의 RSS 모드: 사본(%TEMP%)의 FeedSource 만 고쳐서 8개 소스를 로컬 모의 서버로 돌린다. 원본 backend/ 는 그대로.
  # (실제 제품 코드는 https·고정 호스트만 허용하므로, 이 모드는 수집 로직·분류·묶기·부분 실패 검증용이지 호스트 허용 목록 검증용이 아니다.)
  $fs = Join-Path $work (Join-Path 'src\main\java\com\projecthub' 'news\FeedSource.java')
  $t = Get-Content $fs -Raw -Encoding UTF8
  $t = [regex]::Replace($t, 'new FeedSource\("([a-z-]+)", "([^"]+)", "[^"]+"', { param($m) 'new FeedSource("' + $m.Groups[1].Value + '", "' + $m.Groups[2].Value + '", "http://127.0.0.1:' + $MockPort + '/' + $m.Groups[1].Value + '.xml"' })
  $t = $t.Replace('public static boolean allowed(URI u) {', 'public static boolean allowed(URI u) {' + "`n" + '        if (u != null && "127.0.0.1".equals(u.getHost()) && u.getPort() == ' + $MockPort + ') return true;')
  [System.IO.File]::WriteAllText($fs, $t, (New-Object System.Text.UTF8Encoding($false)))
}
if ($Stub) {
  # 채팅 시험 모드: 가짜 claude(서버 시험 클래스 StubClaude)를 java.exe 로 돌린다. 실제 claude 는 실행하지 않는다.
  # 사본의 build.gradle 에 클래스패스 출력 작업만 덧붙이고(원본 backend/ 는 그대로), 설정은 사본의 config/application.properties 로 준다.
  Add-Content -Path (Join-Path $work 'build.gradle') -Value "`ntasks.register('printStubCp') { dependsOn 'testClasses'; doLast { println 'STUBCP=' + sourceSets.test.runtimeClasspath.asPath } }"
  $env:JAVA_HOME = $jdk
  $ErrorActionPreference = 'Continue'
  $o = & (Join-Path $work 'gradlew.bat') -p $work printStubCp --no-daemon -q 2>&1 | Out-String
  $ErrorActionPreference = 'Stop'
  $m = [regex]::Match($o, 'STUBCP=(.+)'); if (-not $m.Success) { Write-Error "스텁 클래스패스를 못 얻음: $o" }
  $cp = ($m.Groups[1].Value.Trim() -split ';' | Where-Object { $_ -match 'jackson' -or $_ -match 'classes.java.test$' }) -join '|'
  $cp = $cp.Replace('\', '/')
  $llmWork = Join-Path $env:LOCALAPPDATA ('hub-qa-llm-work' + $env:QA_TAG); if (Test-Path $llmWork) { Remove-Item -Recurse -Force $llmWork }; New-Item -ItemType Directory $llmWork | Out-Null
  New-Item -ItemType Directory (Join-Path $work 'config') | Out-Null
  $jx = (Join-Path $jdk 'bin\java.exe').Replace('\', '/')
  $prefix = '-Xshare:auto|-XX:TieredStopAtLevel=1|-cp|' + $cp.Replace('|', ';') + '|com.projecthub.llm.StubClaude'
  $props = @("app.llm.enabled=true", "app.llm.allow-test-cli=true", "app.llm.cli-path=$jx", "app.llm.cli-name=java.exe", "app.llm.cli-prefix-args=$prefix", "app.llm.work-dir=$($llmWork.Replace('\','/'))",
    "app.llm.mask-literals=fakeperson,fake.user@corp.test,testuser", "app.llm.total-timeout-sec=6", "app.llm.init-timeout-sec=3", "app.llm.user-rate=30", "app.llm.user-daily=60", "app.llm.global-daily=300", "app.llm.design-enabled=true", "app.llm.design-daily=50", "app.llm.design-global-daily=300",
    "app.rate.signup-max=1000", "app.rate.login-ip-max=1000", "app.rate.login-max=1000", "app.rate.forgot-max=1000")
  [System.IO.File]::WriteAllLines((Join-Path $work 'config\application.properties'), $props, (New-Object System.Text.UTF8Encoding($false)))
}
if ($Admin) {   # 개발 단계 관리자 모드(app.dev-admin): 설정 파일로만 켠다(사본의 config/application.properties)
  New-Item -ItemType Directory -Force (Join-Path $work "config") | Out-Null
  [System.IO.File]::AppendAllText((Join-Path (Join-Path $work 'config') 'application.properties'), "app.dev-admin=true" + [Environment]::NewLine)
}
$env:JAVA_HOME = $jdk
$env:PORT = "$Port"
$env:SPRING_PROFILES_ACTIVE = "h2"; $env:DB_FILE = (Join-Path $work 'qa-db\apphub')          # 임시 DB
$env:INDEX_FILE = "$index"                               # 화면은 빌드한 frontend/dist/index.html 을 내려줌
$outLog = Join-Path $work 'server.log'
$errLog = Join-Path $work 'server.err.log'
# 창 없이(-WindowStyle Hidden) 실행하고 로그는 파일로 받는다. 환경변수(JAVA_HOME·PORT·DB_FILE·INDEX_FILE)는 위에서 설정해 자식이 상속한다.
# 'cmd /c .\gradlew.bat' : 이 PC 는 현재 폴더에서 실행 파일을 찾지 않아 .\ 가 필요하다. WMI 분리 실행은 불안정해서 쓰지 않는다.
$proc = Start-Process cmd -ArgumentList '/c', '.\gradlew.bat bootRun --no-daemon -q' -WorkingDirectory $work -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru -WindowStyle Hidden
Set-Content -Path (Join-Path $env:TEMP "hub-qa-server-$Port.pid") -Value $proc.Id
for ($i = 0; $i -lt 120; $i++) {
  Start-Sleep 2
  try { $r = Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 2; if ($r.status -eq 'ok') { Write-Output "READY http://127.0.0.1:$Port/  (log: $outLog)"; exit 0 } } catch {}
}
Write-Error "서버가 4분 안에 뜨지 않음. 로그: $outLog, $errLog"
