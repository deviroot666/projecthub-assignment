# 서버 단위시험(gradlew test)을 임시 사본에서 돌린다. 원본 backend/ 와 frontend\src 은 읽기만 한다.
# 사본 구조: %TEMP%\hub-qa-gtest\backend + %TEMP%\hub-qa-gtest\frontend\src  (CampRulesSyncTest 가 user.dir 의 부모에서 frontend\src 을 찾음)
param([string]$Jdk = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot')
$env:PAAP_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\paap')).Path   # 임시 사본 빌드가 PAAP 규칙 원본을 찾게 한다(backend/build.gradle)
$env:DB_DIR = (Resolve-Path (Join-Path $PSScriptRoot '..\db')).Path   # db/schema.sql 원본 위치(임시 사본 빌드용)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:TEMP 'hub-qa-gtest'
if (Test-Path $root) { Remove-Item -Recurse -Force $root }
$dst = Join-Path $root 'backend'; New-Item -ItemType Directory $dst -Force | Out-Null
$src = Join-Path $PSScriptRoot '..\backend' | Resolve-Path
Get-ChildItem $src -Force | Where-Object { $_.Name -notin 'build', 'data', '.gradle', 'bin' } | Copy-Item -Destination $dst -Recurse -Force
New-Item -ItemType Directory (Join-Path $root 'frontend\src') -Force | Out-Null
Copy-Item (Join-Path $PSScriptRoot '..\frontend\src\*') (Join-Path $root 'frontend\src') -Recurse -Force
$env:JAVA_HOME = $Jdk
Push-Location $dst
$ErrorActionPreference = 'Continue'
& .\gradlew.bat test --no-daemon -q *> gtest.log
$code = $LASTEXITCODE
Pop-Location
$t = 0; $f = 0; $s = 0; $skipNames = @()
foreach ($x in Get-ChildItem (Join-Path $dst 'build\test-results\test') -Filter *.xml -ErrorAction SilentlyContinue) {
  [xml]$d = Get-Content $x.FullName -Encoding UTF8; $n = $d.testsuite
  $t += [int]$n.tests; $f += [int]$n.failures + [int]$n.errors; $s += [int]$n.skipped
  foreach ($c in $n.testcase) { if ($c.skipped -ne $null) { $skipNames += ($n.name + '.' + $c.name + ' : ' + $c.skipped.message) } }
}
"EXIT=$code tests=$t fail=$f skip=$s"
$skipNames
Remove-Item -Recurse -Force $root -ErrorAction SilentlyContinue
