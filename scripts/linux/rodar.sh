#!/usr/bin/env bash
# Liga o OD Oferta e mantem ligado (para onde nao tem systemd, como o Ubuntu no celular).
#   bash scripts/linux/rodar.sh            -> liga em segundo plano (pode fechar o terminal)
#   bash scripts/linux/rodar.sh --aqui     -> liga neste terminal (Ctrl+C desliga)
# Se o coordenador sair (atualizacao, erro), liga de novo em 5s.
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"
cd "$RAIZ"
mkdir -p "$DADOS/logs"

if [ "${1:-}" != "--aqui" ] && [ "${1:-}" != "--laco" ]; then
  if [ -n "$(pid_coordenador)" ]; then
    ok "O OD Oferta ja esta rodando. Log: tail -f dados/logs/od-oferta.log"
    exit 0
  fi
  nohup bash "$0" --laco >>"$DADOS/logs/rodar.log" 2>&1 &
  echo $! >"$DADOS/rodar.pid"
  ok "OD Oferta ligado em segundo plano. Painel: http://127.0.0.1:${PAINEL_PORTA:-3000}"
  echo "   Log ao vivo: tail -f dados/logs/od-oferta.log"
  echo "   Desligar:    bash scripts/linux/parar.sh"
  exit 0
fi

[ "${1:-}" = "--laco" ] && echo $$ >"$DADOS/rodar.pid"
export OD_SUPERVISIONADO=1
export TZ="${TZ:-America/Sao_Paulo}"

parar=0
trap 'parar=1; [ -n "${filho:-}" ] && kill -TERM "$filho" 2>/dev/null' INT TERM

while [ "$parar" -eq 0 ]; do
  node scripts/tudo.mjs --producao &
  filho=$!
  wait "$filho"
  codigo=$?
  [ "$parar" -eq 1 ] && break
  echo "[rodar] $(date '+%d/%m/%Y %H:%M:%S') coordenador saiu (codigo $codigo); ligando de novo em 5s..."
  sleep 5
done
rm -f "$DADOS/rodar.pid"
