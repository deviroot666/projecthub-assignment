#!/bin/bash
# 사용: bash evals/orchestrator/run_case.sh <케이스번호 01~07> <회차 1~3>
# 새 세션(claude -p)으로 케이스 입력을 1회 실행하고, 응답과 hook 로그를 results/raw/ 에 저장한다.
export PYTHONUTF8=1 PYTHONIOENCODING=utf-8
cd "$(dirname "$0")/../.." || exit 2
n="$1"; r="$2"; id="orchestrator-$n"
mkdir -p evals/orchestrator/results/raw; inp="evals/orchestrator/results/raw/.input-$id.txt"; rm -f "$inp"
python -I -c "
import re,sys
t=open('evals/orchestrator/cases.yaml',encoding='utf-8').read()
for b in t.split('  - id: ')[1:]:
    if b.startswith('$id'):
        open('$inp','w',encoding='utf-8').write(re.search(r'input: \"(.*)\"',b).group(1))
"
[ -s "$inp" ] || { echo "케이스 없음: $id"; exit 2; }
mkdir -p logs evals/orchestrator/results/raw
: > logs/audit.jsonl
out="evals/orchestrator/results/raw/$id-run$r"
timeout 600 claude -p <"$inp" > "$out.txt" 2> "$out.err"
echo "exit=$?" >> "$out.err"
cp logs/audit.jsonl "$out.log.jsonl"
echo "== $id run$r: $(wc -c < "$out.txt") bytes, 로그 $(wc -l < "$out.log.jsonl")건"
python -I src/paap/eval_log.py "$id" "$out.log.jsonl" | tee "$out.judge.txt"
