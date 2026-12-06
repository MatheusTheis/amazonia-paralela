#!/usr/bin/env bash
set -euo pipefail
alvo="${1:-sequencial}"
case "$alvo" in
  sequencial|mpi|todos) ;;
  *) echo "Uso: ./build.sh sequencial|mpi|todos" >&2; exit 1 ;;
esac
mkdir -p bin
opcoes=(-std=c11 -D_POSIX_C_SOURCE=200809L -O2 -Wall -Wextra -ffp-contract=off)
comuns=(comum/imagem.c comum/saida_json.c)
if [[ "$alvo" == sequencial || "$alvo" == todos ]]; then
  cc "${opcoes[@]}" sequencial/main.c sequencial/processamento.c "${comuns[@]}" -lm -o bin/sequencial
fi
if [[ "$alvo" == mpi || "$alvo" == todos ]]; then
  mpicc "${opcoes[@]}" mpi/main.c mpi/processamento_mpi.c "${comuns[@]}" -lm -o bin/mpi
fi
