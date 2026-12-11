# QA 전체 시험 모음을 한 번에 돌리고 요약표(qa\summary-latest.md)를 만든다. 창 없이 실행하고 끝나면 서버·임시 폴더를 모두 정리한다. 실제 claude 는 실행하지 않는다(스텁만).
# 사용: powershell -NoProfile -ExecutionPolicy Bypass -File qa\run-all.ps1 [-NoJar] [-Only chat-ui,design-ui]
#  서버: 3171(스텁, 관리자 꺼짐), 3172(스텁+관리자 켜짐), 3173(dev-admin.mjs 가 jar 로 직접 띄움). 이미 쓰는 포트면 매개변수(-Port -AdminPort -JarPort)로 바꾼다.
#  계약 시험(F-3): 3174 OFF(AI 꺼짐+모의 RSS, 가입·로그인IP·찾기 한도 1000) → api-contract·chat-contract·proposal-contract-off,
#    3175 PROP(스텁+모의 RSS) → proposal-contract-prop(--scen prop_ok)·proposal-contract-act, 3176 CHAT(스텁) → chat-contract-stub,
#    3179 모의 RSS(MOCK_SCEN=prop_ok). 매개변수 -OffPort -PropPort -ChatPort -MockPort. 해당 시험이 선택되지 않으면 그 서버는 띄우지 않는다.
#    제외(서버를 새로 띄워야 함, 후속 후보): proposal-contract --scen prop_key6·prop_key_bad·prop_bad_nid·prop_link·prop_few_issues·prop_empty·prop_garbage, chat-contract --stub 의 C41~C45·C53(기본 SKIP).
#  -Only 는 이름 앞부분으로도 고른다(계약 시험만): -Only proposal-contract 이면 proposal-contract-off/-prop/-act 모두. 기존 시험 이름은 정확히 일치해야 한다.
#  종료 코드: 합계 FAIL+ERROR > 0 이면 1, 아니면 0.
#  dev-admin.mjs 는 backend\ 사본에서 bootJar 를 만들어 쓴다(1~2분 추가). -NoJar 면 건너뛰고 요약표에 SKIP 으로 적는다.
param([int]$Port = 3171, [int]$AdminPort = 3172, [int]$JarPort = 3173, [int]$OffPort = 3174, [int]$PropPort = 3175, [int]$ChatPort = 3176, [int]$MockPort = 3179, [switch]$NoJar, [string[]]$Only = @())
$env:PAAP_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\paap')).Path   # 임시 사본 빌드가 PAAP 규칙 원본을 찾게 한다(backend/build.gradle)
$env:DB_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\db')).Path   # db/schema.sql 원본 위치(임시 사본 빌드용)
$ErrorActionPreference = 'Continue'
$Only = @($Only | ForEach-Object { $_ -split ',' } | Where-Object { $_ })   # -File 로 부르면 쉼표 목록이 한 문자열로 와서 직접 나눈다
$qa = $PSScriptRoot
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
if (-not (Test-Path $node)) { Write-Error 'node 를 찾을 수 없어요'; exit 2 }
$tag = '-all' + (Get-Date -Format 'HHmm')
$tagA = $tag + 'a'
$out = Join-Path $env:TEMP ('hub-qa-all' + $tag); New-Item -ItemType Directory -Force $out | Out-Null
$started = Get-Date
$rows = @(); $script:retrying = $false
# 작업 명세 내보내기(D-89) 시험용: 임시 폴더 안의 빈 폴더를 app.handoff.root 로(환경변수로 서버에 전달, 임시 폴더 밖 값은 서버가 거부). 끝나면 지운다.
$handoffRoot = Join-Path $out 'handoff-root'; New-Item -ItemType Directory -Force $handoffRoot | Out-Null
$env:APP_HANDOFF_ROOT = $handoffRoot; $env:APP_HANDOFF_ALLOW_TEST_ROOT = 'true'
function Wait-Health($p, $sec) { for ($i = 0; $i -lt ($sec / 3); $i++) { try { if ((Invoke-RestMethod "http://127.0.0.1:$p/api/health" -TimeoutSec 2).status -eq 'ok') { return $true } } catch {}; Start-Sleep 3 }; return $false }
function Selected($name) {   # -Only 선택 여부. 계약 시험(이름에 -contract)만 앞부분 일치도 허용한다
  if ($Only.Count -eq 0) { return $true }
  foreach ($o in $Only) { if ($o -eq $name) { return $true }; if ($name -like '*-contract*' -and $name.StartsWith($o)) { return $true } }
  return $false
}
function Add-ErrorRow($name, $why) {   # 서버가 안 뜨는 등 시험을 못 돌린 경우: ERROR 1 로 센다
  if (-not (Selected $name)) { return }
  Write-Output ("{0,-22} ERROR  {1}" -f $name, $why)
  $script:rows += [pscustomobject]@{ name = $name; sec = 0; exit = -1; pass = 0; fail = 0; error = 1; obs = 0; skip = 0; ids = $why; ok = $false }
}
function Port-Busy($p) { return [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) }
function Start-Qa($port, $t, $extra, [bool]$stub = $true) {
  $env:QA_TAG = $t
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $qa 'start-server.ps1'), '-Port', "$port") + $(if ($stub) { @('-Stub') } else { @() }) + $extra
  Start-Process powershell -ArgumentList $a -RedirectStandardOutput (Join-Path $out "start-$port.txt") -RedirectStandardError (Join-Path $out "start-$port.err.txt") -WindowStyle Hidden | Out-Null
}
function Stop-Qa($port, $t) { $env:QA_TAG = $t; & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $qa 'stop-server.ps1') -Port $port *> $null }
function Run-Test($name, $argList, [switch]$strict) {   # -strict(계약 시험): SUMMARY 가 없거나 SUMMARY 에 실패가 없는데 종료 코드가 0 이 아니면 ERROR 1
  if (-not (Selected $name)) { return }
  $log = Join-Path $out ($name + $(if ($script:retrying) { '-retry' } else { '' }) + '.txt'); $t0 = Get-Date
  $p = Start-Process $node -ArgumentList $argList -WorkingDirectory $qa -RedirectStandardOutput $log -RedirectStandardError (Join-Path $out "$name.err.txt") -WindowStyle Hidden -PassThru -Wait
  $sec = [int]((Get-Date) - $t0).TotalSeconds
  $line = (Get-Content $log -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_ -match '^SUMMARY ' } | Select-Object -Last 1)
  $r = [ordered]@{ name = $name; sec = $sec; exit = $p.ExitCode; pass = 0; fail = 0; error = 0; obs = 0; skip = 0; ids = ''; ok = $false }
  if ($line) {
    foreach ($k in 'PASS', 'FAIL', 'ERROR', 'OBS', 'SKIP') { if ($line -match "$k (\d+)") { $r[$k.ToLower()] = [int]$Matches[1] } }
    if ($line -match 'FAIL/ERROR: (.+)$') { $r.ids = $Matches[1].Trim() }
    $r.ok = $true
  }
  # FAIL/ERROR 항목 id 는 로그의 FAIL·ERROR 줄에서 직접 모은다(시험마다 SUMMARY 에 id 를 안 적는 것도 있어서)
  $idl = @(Get-Content $log -Encoding UTF8 -ErrorAction SilentlyContinue | Where-Object { $_ -match '^(FAIL|ERROR)\s+(\S+)' } | ForEach-Object { ($_ -split '\s+')[1] } | Select-Object -Unique)
  if ($idl.Count -gt 0) { $r.ids = ($idl -join ',') }
  if ($strict -and ($r.fail + $r.error) -eq 0 -and $p.ExitCode -ne 0) { $r.error = 1; if (-not $r.ids) { $r.ids = 'exit-' + $p.ExitCode } }
  Write-Output ("{0,-22} {1}" -f $name, $(if ($line) { $line } else { '(SUMMARY 없음 — 로그: ' + $log + ')' }))
  if (($r.fail + $r.error) -gt 0 -and -not $script:retrying) {
    $first = $r.ids; $script:retrying = $true
    Write-Output ('  → 흔들림 구분을 위해 한 번 더 실행: ' + $name)
    Run-Test $name $argList -strict:$strict
    $script:retrying = $false
    $last = $script:rows[-1]; $stable = @(); foreach ($i in ($first -split ',\s*')) { if ($i -and (($last.ids -split ',\s*') -contains $i)) { $stable += $i } }
    $flaky = @(); foreach ($i in ($first -split ',\s*')) { if ($i -and -not ($stable -contains $i)) { $flaky += $i } }; $last | Add-Member -NotePropertyName flaky -NotePropertyValue ($flaky -join ',') -Force; $last | Add-Member -NotePropertyName stable -NotePropertyValue ($stable -join ',') -Force
    return
  }
  $script:rows += [pscustomobject]$r
}
$jarDir = Join-Path $env:TEMP ('hub-qa-jar' + $tag)
try {
  $needMain = [bool](@('chat-ui', 'proposal-ui', 'check-ask-ui', 'design-ui', 'dev-admin-ui') | Where-Object { Selected $_ })
  $needAdmin = Selected 'dev-admin-ui'
  $okA = $false; $okB = $false
  if ($needMain) {
    Start-Qa $Port $tag @(); $okA = Wait-Health $Port 300
    if ($needAdmin) { Start-Qa $AdminPort $tagA @('-Admin'); $okB = Wait-Health $AdminPort 300 }
    Write-Output "서버: $Port=$okA  $AdminPort(관리자)=$okB"
    if (-not $okA) { throw "서버 $Port 가 안 떴어요: $out" }
  }
  $base = "http://127.0.0.1:$Port"
  if ($needMain) {
  Run-Test 'chat-ui' @('chat-ui.mjs', '--base', $base)
  Run-Test 'proposal-ui' @('proposal-ui.mjs', '--base', $base)
  Run-Test 'check-ask-ui' @('check-ask-ui.mjs', '--base', $base)
  Run-Test 'design-ui' @('design-ui.mjs', '--base', $base)
  }
  if ($needAdmin -and $okB -and -not (Wait-Health $AdminPort 6)) { Write-Output "관리자 서버($AdminPort)가 중간에 내려가 다시 띄워요"; Stop-Qa $AdminPort $tagA; Start-Qa $AdminPort $tagA @('-Admin'); $okB = Wait-Health $AdminPort 300 }
  if ($okB) { Run-Test 'dev-admin-ui' @('dev-admin-ui.mjs', '--on', "http://127.0.0.1:$AdminPort", '--off', $base) }
  # dev-admin.mjs: 서버를 직접 띄운다(관리자 꺼짐/켜짐/기동 거부). jar 가 필요하다.
  if (-not $NoJar -and ($Only.Count -eq 0 -or $Only -contains 'dev-admin')) {
    New-Item -ItemType Directory -Force $jarDir | Out-Null
    Get-ChildItem (Join-Path $qa '..\backend') -Force | Where-Object { $_.Name -notin 'build', 'data', '.gradle', 'bin' } | Copy-Item -Destination $jarDir -Recurse -Force
    $bg = Join-Path $jarDir 'build.gradle'; if ((Test-Path $bg) -and -not (Test-Path 'C:\Program Files\Eclipse Adoptium\jdk-17*')) { $bt = [System.IO.File]::ReadAllText($bg); $bt2 = $bt.Replace('JavaLanguageVersion.of(17)', 'JavaLanguageVersion.of(21)'); if ($bt2 -ne $bt) { [System.IO.File]::WriteAllText($bg, $bt2, (New-Object System.Text.UTF8Encoding($false))) } }   # 이 PC 는 JDK 21 만 있음(사본만 고침)
    $env:JAVA_HOME = $(if ($env:QA_JDK) { $env:QA_JDK } elseif ($env:JAVA_HOME) { $env:JAVA_HOME } else { '' })
    Start-Process cmd -ArgumentList '/c', '.\gradlew.bat bootJar --no-daemon -q' -WorkingDirectory $jarDir -RedirectStandardOutput (Join-Path $out 'jar.txt') -RedirectStandardError (Join-Path $out 'jar.err.txt') -WindowStyle Hidden -Wait | Out-Null
    $jar = Get-ChildItem (Join-Path $jarDir 'build\libs') -Filter '*.jar' -ErrorAction SilentlyContinue | Where-Object { $_.Name -notmatch 'plain' } | Select-Object -First 1
    if ($jar) { Run-Test 'dev-admin' @('dev-admin.mjs', '--jar', $jar.FullName, '--port', "$JarPort") } else { Write-Output 'dev-admin: jar 를 못 만들어 건너뜀'; $script:rows += [pscustomobject]@{ name = 'dev-admin'; sec = 0; exit = -1; pass = 0; fail = 0; error = 0; obs = 0; skip = 0; ids = 'jar 빌드 실패'; ok = $false } }
  } elseif ($NoJar) { $script:rows += [pscustomobject]@{ name = 'dev-admin'; sec = 0; exit = 0; pass = 0; fail = 0; error = 0; obs = 0; skip = 0; ids = '-NoJar 로 건너뜀'; ok = $false } }
}
finally {
  Stop-Qa $Port $tag; Stop-Qa $AdminPort $tagA
  Remove-Item -Recurse -Force $jarDir -ErrorAction SilentlyContinue
  Get-ChildItem $env:TEMP -Directory -Filter 'hub-qa-edge-*' -ErrorAction SilentlyContinue | ForEach-Object { Remove-Item $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }
  $env:QA_TAG = ''; $env:APP_HANDOFF_ROOT = ''; $env:APP_HANDOFF_ALLOW_TEST_ROOT = ''
  Remove-Item -Recurse -Force $handoffRoot -ErrorAction SilentlyContinue
}
# ── 계약 시험(F-3): api-contract, chat-contract, proposal-contract 를 전용 서버로 돌린다(실제 claude 없음: OFF 는 AI 꺼짐, 나머지는 스텁) ──
$ctNames = 'api-contract', 'chat-contract', 'proposal-contract-off', 'chat-contract-stub', 'proposal-contract-prop', 'proposal-contract-act'
$needOff = [bool](@('api-contract', 'chat-contract', 'proposal-contract-off') | Where-Object { Selected $_ })
$needProp = [bool](@('proposal-contract-prop', 'proposal-contract-act') | Where-Object { Selected $_ })
$needChat = Selected 'chat-contract-stub'
$tagC = $tag + 'c'; $tagD = $tag + 'd'; $tagE = $tag + 'e'; $mockProc = $null
$offBase = "http://127.0.0.1:$OffPort"; $propBase = "http://127.0.0.1:$PropPort"; $chatBase = "http://127.0.0.1:$ChatPort"
if ($needOff -or $needProp -or $needChat) {
  try {
    $okOff = $false; $okProp = $false; $okChat = $false; $okMock = $false
    if ($needOff -or $needProp) {   # 모의 RSS(MOCK_SCEN=prop_ok): OFF·PROP 서버가 같이 본다
      if (Port-Busy $MockPort) { Write-Output "모의 RSS 포트 $MockPort 가 이미 쓰이고 있어요" }
      else {
        $env:MOCK_SCEN = 'prop_ok'
        $mockProc = Start-Process $node -ArgumentList @('mock-rss.mjs', "$MockPort") -WorkingDirectory $qa -RedirectStandardOutput (Join-Path $out 'mock-rss.txt') -RedirectStandardError (Join-Path $out 'mock-rss.err.txt') -WindowStyle Hidden -PassThru
        Remove-Item Env:MOCK_SCEN -ErrorAction SilentlyContinue
        Start-Sleep 2; $okMock = [bool](Port-Busy $MockPort)
      }
    }
    $busy = @(); foreach ($x in @(@($needOff, $OffPort), @($needProp, $PropPort), @($needChat, $ChatPort))) { if ($x[0] -and (Port-Busy $x[1])) { $busy += $x[1] } }
    if ($busy.Count -gt 0) { Write-Output ("이미 쓰이는 포트: " + ($busy -join ',')) }
    # OFF 서버: AI 꺼짐 + 모의 RSS. 가입·로그인IP·찾기 한도만 환경변수로 올린다(로그인 계정 한도 app.rate.login-max=5 는 그대로: P42)
    if ($needOff -and $OffPort -notin $busy -and $okMock) {
      $env:APP_RATE_SIGNUP_MAX = '1000'; $env:APP_RATE_LOGIN_IP_MAX = '1000'; $env:APP_RATE_FORGOT_MAX = '1000'
      Start-Qa $OffPort $tagC @('-Mock', '-MockPort', "$MockPort") $false
      Remove-Item Env:APP_RATE_SIGNUP_MAX, Env:APP_RATE_LOGIN_IP_MAX, Env:APP_RATE_FORGOT_MAX -ErrorAction SilentlyContinue   # 빈 값으로 두면 Spring 이 빈 문자열로 읽어 실패하므로 지운다
    }
    if ($needProp -and $PropPort -notin $busy -and $okMock) { Start-Qa $PropPort $tagD @('-Mock', '-MockPort', "$MockPort") }   # F-4: 관리자 모드 없이도 FAIL 0 으로 확인돼 -Admin 을 뺐다(챗봇+관리자 동시 켜짐 조합 축소)
    if ($needChat -and $ChatPort -notin $busy) { Start-Qa $ChatPort $tagE @() }
    if ($needOff -and $OffPort -notin $busy -and $okMock) { $okOff = Wait-Health $OffPort 300 }
    if ($needProp -and $PropPort -notin $busy -and $okMock) { $okProp = Wait-Health $PropPort 300 }
    if ($needChat -and $ChatPort -notin $busy) { $okChat = Wait-Health $ChatPort 300 }
    Write-Output "계약 서버: $OffPort(OFF)=$okOff  $PropPort(PROP)=$okProp  $ChatPort(CHAT)=$okChat  모의RSS $MockPort=$okMock"
    function Wait-News($base, $names) {   # 첫 수집이 끝날 때까지(최대 120초). 못 기다리면 그 시험들을 ERROR 로 적고 $false
      & $node (Join-Path $qa 'wait-news.mjs') $base 120 *> (Join-Path $out ('wait-news-' + ($base -replace '\D', '') + '.txt'))
      if ($LASTEXITCODE -ne 0) { foreach ($n in $names) { Add-ErrorRow $n ("첫 뉴스 수집 대기 실패(종료 코드 $LASTEXITCODE)") }; return $false }
      return $true
    }
    $why = { param($ok, $p) if ($p -in $busy) { "포트 $p 가 이미 쓰이고 있어요" } elseif (-not $okMock -and $p -ne $ChatPort) { '모의 RSS 를 못 띄웠어요' } else { "서버 $p 가 안 떴어요" } }
    # OFF 서버 시험
    if ($needOff) {
      if (-not $okOff) { foreach ($n in 'api-contract', 'chat-contract', 'proposal-contract-off') { Add-ErrorRow $n (& $why $okOff $OffPort) } }
      else {
        if (Wait-News $offBase @('api-contract')) { Run-Test 'api-contract' @('api-contract.mjs', $offBase) -strict:$true }   # 뉴스 시험(P48~)은 첫 수집이 필요해 먼저 기다린다
        Run-Test 'chat-contract' @('chat-contract.mjs', '--base', $offBase) -strict:$true
        Run-Test 'proposal-contract-off' @('proposal-contract.mjs', '--base', $offBase, '--part', 'off') -strict:$true
      }
    }
    if ($needChat) {
      if (-not $okChat) { Add-ErrorRow 'chat-contract-stub' (& $why $okChat $ChatPort) }
      else { Run-Test 'chat-contract-stub' @('chat-contract.mjs', '--base', $chatBase, '--stub') -strict:$true }
    }
    if ($needProp) {
      if (-not $okProp) { foreach ($n in 'proposal-contract-prop', 'proposal-contract-act') { Add-ErrorRow $n (& $why $okProp $PropPort) } }
      else {
        if (Wait-News $propBase @('proposal-contract-prop')) { Run-Test 'proposal-contract-prop' @('proposal-contract.mjs', '--base', $propBase, '--part', 'prop', '--scen', 'prop_ok') -strict:$true }
        Run-Test 'proposal-contract-act' @('proposal-contract.mjs', '--base', $propBase, '--part', 'act') -strict:$true
      }
    }
  }
  finally {
    Stop-Qa $OffPort $tagC; Stop-Qa $PropPort $tagD; Stop-Qa $ChatPort $tagE
    if ($mockProc) { & taskkill /T /F /PID $mockProc.Id 2>&1 | Out-Null }
    $env:QA_TAG = ''; Remove-Item Env:MOCK_SCEN, Env:APP_RATE_SIGNUP_MAX, Env:APP_RATE_LOGIN_IP_MAX, Env:APP_RATE_FORGOT_MAX -ErrorAction SilentlyContinue
  }
}
# ── 요약표 ──
$md = @()
$md += '# QA 시험 요약 (자동 생성)'
$md += ''
$md += ('- 실행: {0} ~ {1} (스텁 서버, 실제 claude 없음)' -f $started.ToString('yyyy-MM-dd HH:mm'), (Get-Date).ToString('HH:mm'))
$md += ('- 서버 사본: backend\ 를 임시 폴더에 복사해 실행, 끝나서 종료·삭제함. 로그: %TEMP%\{0}' -f (Split-Path $out -Leaf))   # 사용자 폴더 경로를 요약에 남기지 않는다(커밋되는 파일)
$md += ''
$md += '| 시험 | PASS | FAIL | ERROR | OBS | SKIP | 시간(초) | 재실행 뒤 FAIL/ERROR | 두 번 다 나온 항목(안정) | 첫 실행에만 나온 항목(흔들림) |'
$md += '|---|---:|---:|---:|---:|---:|---:|---|---|---|'
foreach ($r in $rows) { $md += ('| {0} | {1} | {2} | {3} | {4} | {5} | {6} | {7} | {8} | {9} |' -f $r.name, $r.pass, $r.fail, $r.error, $r.obs, $r.skip, $r.sec, $(if ($r.ids) { $r.ids } elseif (-not $r.ok) { '요약 없음' } else { '' }), $(if ($r.PSObject.Properties['stable']) { $r.stable } else { '' }), $(if ($r.PSObject.Properties['flaky']) { $r.flaky } else { '' })) }
$tot = @{ pass = 0; fail = 0; error = 0 }; foreach ($r in $rows) { $tot.pass += $r.pass; $tot.fail += $r.fail; $tot.error += $r.error }
$md += ''
$md += ('합계: PASS {0} / FAIL {1} / ERROR {2}' -f $tot.pass, $tot.fail, $tot.error)
$md += ''
$md += '※ FAIL·ERROR 가 시험 쪽인지 제품 쪽인지는 team\reports\qa.md 의 해당 보고를 본다. 이 표는 숫자만 모은다.'
[System.IO.File]::WriteAllLines((Join-Path $qa 'summary-latest.md'), $md, (New-Object System.Text.UTF8Encoding($false)))
Write-Output ('요약: ' + (Join-Path $qa 'summary-latest.md'))
if (($tot.fail + $tot.error) -gt 0) { exit 1 } else { exit 0 }   # 합계 FAIL+ERROR 가 있으면 1
