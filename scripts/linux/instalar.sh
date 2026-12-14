#!/usr/bin/env bash
# Instala o OD Oferta num servidor Linux (VPS Ubuntu/Debian) ou no celular (Ubuntu dentro do Termux).
#   bash scripts/linux/instalar.sh
# Faz: Node 22 (se faltar) -> dependencias -> build -> .env -> servico que liga sozinho.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"
cd "$RAIZ"

titulo "OD OFERTA | Instalacao no Linux"

if eh_termux_puro; then
  falha "Voce esta no Termux direto. O painel precisa de um Ubuntu dentro do Termux."
  echo "   Rode no Termux:"
  echo "     pkg install -y proot-distro git"
  echo "     proot-distro install ubuntu"
  echo "     proot-distro login ubuntu"
  echo "   e, dentro do Ubuntu, clone o projeto e rode este script de novo."
  echo "   Passo a passo completo: INSTALAR-NO-LINUX.md"
  exit 1
fi

# ---------- Programas basicos ----------
if command -v apt-get >/dev/null 2>&1; then
  falta=()
  for p in git curl ca-certificates; do
    dpkg -s "$p" >/dev/null 2>&1 || falta+=("$p")
  done
  if [ ${#falta[@]} -gt 0 ]; then
    passo "Instalando ${falta[*]}..."
    $SUDO apt-get update -y
    $SUDO apt-get install -y "${falta[@]}"
  fi
fi

# ---------- Node.js 22+ ----------
if ! node_ok; then
  passo "Instalando o Node.js 22 (o sistema precisa do 22.5 ou mais novo)..."
  if command -v apt-get >/dev/null 2>&1; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO bash -
    $SUDO apt-get install -y nodejs
  else
    falha "Nao sei instalar o Node aqui (sem apt). Instale o Node.js 22 e rode de novo."
    exit 1
  fi
fi
node_ok || { falha "Node $(node -v 2>/dev/null) e antigo demais. Precisa do 22.5+."; exit 1; }
ok "Node $(node -v)"

# ---------- Fuso horario ----------
# Os horarios dos grupos e do @todos sao do Brasil. VPS e Ubuntu do celular costumam vir em UTC.
if [ ! -f .env ]; then
  passo "Criando o .env (configuracoes deste servidor)..."
  cp .env.example .env
  ok ".env criado. Ajuste PAINEL_HOST e NEXT_PUBLIC_APP_URL se for abrir o painel de outro aparelho."
fi

# ---------- Dependencias ----------
passo "Instalando dependencias do painel (pode levar alguns minutos)..."
npm install --no-audit --no-fund
passo "Instalando o motor do WhatsApp..."
(cd servicos/whatsapp && npm install --no-audit --no-fund)

# ---------- Build ----------
passo "Preparando o painel (build). No celular pode levar de 5 a 15 minutos..."
# Celular/VPS pequena: limita a memoria do build para nao travar o aparelho
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo 4096)
if [ "$mem_mb" -lt 3000 ]; then export NODE_OPTIONS="--max-old-space-size=1536"; fi
npm run build || { rm -rf .next; npm run build; }
ok "Painel pronto."

mkdir -p "$DADOS"
chmod +x scripts/linux/*.sh

# ---------- Ligar sozinho ----------
if tem_systemd; then
  passo "Criando o servico '$SERVICO' (liga junto com o servidor e volta se cair)..."
  usuario="$(id -un)"
  nodebin="$(command -v node)"
  $SUDO tee "/etc/systemd/system/$SERVICO.service" >/dev/null <<EOF
[Unit]
Description=OD Oferta (painel + WhatsApp + piloto automatico)
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
Type=simple
User=$usuario
WorkingDirectory=$RAIZ
Environment=OD_SUPERVISIONADO=1
Environment=TZ=America/Sao_Paulo
ExecStart=$nodebin scripts/tudo.mjs --producao
Restart=always
RestartSec=5
KillMode=mixed
TimeoutStopSec=20

[Install]
WantedBy=multi-user.target
EOF
  $SUDO systemctl daemon-reload
  $SUDO systemctl enable --now "$SERVICO"
  ok "Servico ligado. Ver o log: journalctl -u $SERVICO -f   (ou tail -f dados/logs/od-oferta.log)"
else
  aviso "Sem systemd (normal no celular). Para ligar: bash scripts/linux/rodar.sh"
  if eh_proot; then
    echo "   Para ligar sozinho quando o celular reiniciar, veja 'Ligar sozinho' no INSTALAR-NO-LINUX.md."
  fi
fi

titulo "Pronto"
echo "   Painel: http://127.0.0.1:${PAINEL_PORTA:-3000}  (na primeira vez, abra /instalar)"
echo "   Depois: Conexoes -> Gerar QR Code e leia com o WhatsApp."
aviso "Desligue o OD Oferta do computador antes: a mesma conta de WhatsApp em dois lugares fica caindo."
