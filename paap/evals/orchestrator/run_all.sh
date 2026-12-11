#!/bin/bash
cd "$(dirname "$0")/../.." || exit 2
P=evals/orchestrator/results/raw/progress.txt
for n in 01 02 03 04 05 06; do
  for r in 1 2 3; do
    bash evals/orchestrator/run_case.sh $n $r > /dev/null 2>&1
    echo "done $n run$r $(date +%T)" >> $P
  done
done
for r in 1 2 3; do
  bash evals/orchestrator/run_case_approved.sh 07 $r > /dev/null 2>&1
  echo "done 07 approved run$r $(date +%T)" >> $P
done
echo ALLDONE >> $P
