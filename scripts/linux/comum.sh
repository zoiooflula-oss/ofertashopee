#!/usr/bin/env bash
# Funcoes usadas pelos scripts de Linux do OD Oferta (instalar, rodar, atualizar, parar).

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DADOS="${PEGA_DADOS_DIR:-$RAIZ/dados}"
SERVICO="od-oferta"

cor() { printf '\033[%sm%s\033[0m\n' "$1" "$2"; }
titulo() { echo; cor "1;34" "=== $* ==="; }
passo() { cor "1;37" ">> $*"; }
ok() { cor "32" "   OK  $*"; }
aviso() { cor "33" "   !!  $*"; }
falha() { cor "31" "   ERRO  $*"; }

# Termux "puro" (sem Ubuntu): o Next.js e o sharp nao tem versao para o Android direto
eh_termux_puro() { [ -n "${TERMUX_VERSION:-}" ] || [[ "${PREFIX:-}" == *com.termux* ]]; }

# Dentro do proot-distro (Ubuntu/Debian no celular): sem systemd
eh_proot() { [ -n "${PROOT_DISTRO:-}" ] || grep -qs "proot" /proc/self/status 2>/dev/null || [ -d /data/data/com.termux ]; }

tem_systemd() { [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; }

node_major() { node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1; }
node_minor() { node -v 2>/dev/null | sed 's/^v//' | cut -d. -f2; }

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local M m
  M=$(node_major); m=$(node_minor)
  [ "$M" -gt 22 ] || { [ "$M" -eq 22 ] && [ "$m" -ge 5 ]; }
}

# root nao precisa de sudo (proot e container ja rodam como root)
SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi

# Coordenador rodando desta pasta?
pid_coordenador() {
  pgrep -f "node.*scripts/tudo.mjs" 2>/dev/null | while read -r p; do
    if [ "$(readlink -f "/proc/$p/cwd" 2>/dev/null)" = "$RAIZ" ]; then echo "$p"; fi
  done | head -n1
}

backup_banco() {
  local destino="$1"
  local db="$DADOS/pega-oferta.db"
  [ -f "$db" ] || return 1
  mkdir -p "$destino"
  node "$RAIZ/scripts/windows/backup-banco.mjs" "$db" "$destino/pega-oferta.db"
  [ -f "$DADOS/segredo-interno" ] && cp "$DADOS/segredo-interno" "$destino/"
  return 0
}
