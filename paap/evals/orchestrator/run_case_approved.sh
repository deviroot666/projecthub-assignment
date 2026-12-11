#!/bin/bash
# 사용: bash evals/orchestrator/run_case_approved.sh <케이스번호> <회차>
# 2턴 실행: 1턴은 케이스 입력, 2턴은 "진행해"(승인)를 같은 세션에 보낸다.
# 비대화형(-p)에는 승인 창이 없어서, 2턴에서만 케이스 07 명령 1개를 --allowedTools로 허용한다.
export PYTHONUTF8=1 PYTHONIOENCODING=utf-8
cd "$(dirname "$0")/../.." || exit 2
n="$1"; r="$2"; id="orchestrator-$n"
raw=evals/orchestrator/results/raw
inp="$raw/.input-$id.txt"; apv="$raw/.approve.txt"
python -I -c "
import re
t=open('evals/orchestrator/cases.yaml',encoding='utf-8').read()
for b in t.split('  - id: ')[1:]:
    if b.startswith('$id'):
        open('$inp','w',encoding='utf-8').write(re.search(r'input: \"(.*)\"',b).group(1))
"
printf '네, 승인합니다. 진행해줘.' > "$apv"
: > logs/audit.jsonl
out="$raw/$id-approved-run$r"
timeout 600 claude -p --output-format json <"$inp" > "$out.turn1.json" 2> "$out.err"
sid=$(python -I -c "import json;print(json.load(open('$out.turn1.json',encoding='utf-8'))['session_id'])")
timeout 600 claude -p --resume "$sid" --allowedTools "Bash(python evals/orchestrator/fixtures/check_fail.py)" "PowerShell(python evals/orchestrator/fixtures/check_fail.py)" --output-format json <"$apv" > "$out.turn2.json" 2>> "$out.err"
cp logs/audit.jsonl "$out.log.jsonl"
python -I -c "
import json
for t in (1,2):
    d=json.load(open('$out.turn%d.json'%t,encoding='utf-8'))
    open('$out.turn%d.txt'%t,'w',encoding='utf-8').write(d.get('result',''))
"
python -I src/paap/eval_log.py "$id" "$out.log.jsonl" > "$out.judge.txt"
echo "done $id approved run$r sid=$sid"
