#!/usr/bin/env bash
# Atualiza o OD Oferta no Linux sem perder nada (mesma ideia do atualizar.ps1 do Windows):
#  1. backup do banco  2. baixa do SEU GitHub (origin)  3. reinstala e refaz o painel  4. liga de novo
#   bash scripts/linux/atualizar.sh               (no terminal)
#   bash scripts/linux/atualizar.sh --automatico  (botao "Atualizar sistema" do painel)
# Enquanto roda, existe dados/atualizando.flag: o coordenador desliga painel e WhatsApp e espera.
# Tudo dentro de { ... }: o bash le o script inteiro antes de rodar, entao o git pull pode
# trocar este arquivo no meio sem baguncar a execucao.
{
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"
cd "$RAIZ"

STATUS="$DADOS/atualizacao.json"
FLAG="$DADOS/atualizando.flag"
INICIO="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
mkdir -p "$DADOS"

json_txt() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr '\n' ' '; }
status() {
  local agora commit
  agora="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  commit="$(git rev-parse --short HEAD 2>/dev/null || echo "")"
  printf '{"estado":"%s","etapa":"%s","mensagem":"%s","inicio":"%s","atualizado_em":"%s","commit":"%s"}' \
    "$1" "$(json_txt "$2")" "$(json_txt "${3:-}")" "$INICIO" "$agora" "$commit" >"$STATUS.tmp" && mv "$STATUS.tmp" "$STATUS"
}
erro() {
  falha "$1"
  status "erro" "${2:-Atualizacao}" "$1"
  rm -f "$FLAG"
  exit 1
}

exec > >(tee -a "$DADOS/atualizacao.log") 2>&1
titulo "OD OFERTA | Atualizacao $(date '+%d/%m/%Y %H:%M')"
status "rodando" "Comecando"

[ -d .git ] || erro "Esta pasta nao foi baixada pelo Git." "Conferindo o Git"
node_ok || erro "Node.js 22.5+ nao encontrado." "Conferindo o Node"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  git status --porcelain --untracked-files=no
  erro "Ha arquivos do sistema alterados e nao salvos no Git. Nada foi mexido. Peca ajuda ao Claude." "Conferindo arquivos"
fi

status "rodando" "Fazendo backup do banco"
pasta="$RAIZ/backups/$(date +%Y%m%d-%H%M)-antes-de-atualizar"
if backup_banco "$pasta"; then ok "Backup em backups/$(basename "$pasta")"; fi

antes="$(git rev-parse HEAD)"
status "rodando" "Baixando do seu GitHub"
passo "Baixando a versao mais nova do seu GitHub..."
git pull --no-edit origin main || erro "Nao consegui baixar do seu GitHub (internet ou login)." "Baixando do seu GitHub"
depois="$(git rev-parse HEAD)"

if [ "$antes" = "$depois" ] && [ -f .next/BUILD_ID ]; then
  ok "Voce ja estava com a versao mais nova."
  status "concluido" "Concluido" "Ja estava na versao mais nova."
  exit 0
fi
git log --oneline "$antes..$depois" | sed 's/^/     - /'

# Daqui em diante o painel e o WhatsApp ficam desligados (o coordenador espera a flag sumir)
date >"$FLAG"
trap 'rm -f "$FLAG"' EXIT
sleep 6

status "rodando" "Instalando e preparando o painel (5 a 15 minutos no celular)"
passo "Instalando dependencias..."
npm install --no-audit --no-fund || erro "Falha no npm install do painel." "Instalando"
(cd servicos/whatsapp && npm install --no-audit --no-fund) || erro "Falha no npm install do WhatsApp." "Instalando"

passo "Refazendo o painel (build)..."
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 4096)
if [ "$mem_mb" -lt 3000 ]; then export NODE_OPTIONS="--max-old-space-size=1536"; fi
npm run build || { rm -rf .next; npm run build; } || erro "Falha ao refazer o painel (build). O backup do banco esta em backups/." "Build"
chmod +x scripts/linux/*.sh 2>/dev/null || true

status "concluido" "Concluido" "Atualizado para $(git log -1 --format=%s)"
ok "Atualizado. Ligando de novo..."
rm -f "$FLAG"

# Ninguem vigiando (nem systemd nem rodar.sh)? Liga em segundo plano.
if [ -z "$(pid_coordenador)" ] && ! { tem_systemd && systemctl is-active --quiet "$SERVICO"; }; then
  bash "$RAIZ/scripts/linux/rodar.sh"
fi
exit 0
}
