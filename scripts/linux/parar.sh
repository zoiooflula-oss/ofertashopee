#!/usr/bin/env bash
# Desliga o OD Oferta no Linux (servico do systemd ou o rodar.sh).
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"
cd "$RAIZ"

if tem_systemd && systemctl is-active --quiet "$SERVICO" 2>/dev/null; then
  $SUDO systemctl stop "$SERVICO"
  ok "Servico $SERVICO desligado (volta sozinho no proximo boot; para nao voltar: sudo systemctl disable $SERVICO)."
  exit 0
fi

if [ -f "$DADOS/rodar.pid" ]; then
  kill -TERM "$(cat "$DADOS/rodar.pid")" 2>/dev/null || true
  rm -f "$DADOS/rodar.pid"
fi
p="$(pid_coordenador)"
if [ -n "$p" ]; then
  kill -TERM "$p" 2>/dev/null || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    kill -0 "$p" 2>/dev/null || break
    sleep 1
  done
  kill -KILL "$p" 2>/dev/null || true
  ok "OD Oferta desligado."
else
  ok "O OD Oferta nao estava rodando."
fi
