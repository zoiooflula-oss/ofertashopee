<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-escuro.png">
    <img src="docs/logo.png" alt="OD Oferta" width="380">
  </picture>
</p>

<p align="center">
  <img src="docs/coruja.webp" alt="A coruja do OD Oferta trabalhando no notebook" width="260">
</p>

<p align="center"><strong>Ofertas no automático para os seus grupos de WhatsApp e Telegram.</strong><br>
Garimpa ofertas, limpa o texto, troca o link pela <em>sua</em> tag de afiliado, barra repetidas e dispara nos grupos, no horário certo.</p>

---

## O que é

O **OD Oferta** é um sistema que roda **no seu computador** (ou numa VPS) e cuida da operação inteira de um grupo de ofertas:

```
fonte / grupo espelhado / Shopee API  →  limpa o texto  →  troca o link pela sua tag  →  barra repetida
        →  Ofertas (nova → aprovada → enviada)  →  WhatsApp · Telegram · Outras redes · Vitrine
```

É uma **distribuição própria**, mantida neste repositório, construída a partir do projeto open-source
[Pega Oferta](https://github.com/matheusmongarde/pega-oferta) (licença MIT), com identidade nova e várias funções
refeitas e adicionadas (lista completa abaixo).

## ✨ Funcionalidades

### Feitas ou refeitas no OD Oferta

| Área | O que faz |
| --- | --- |
| 🦉 **Identidade OD Oferta** | Nome, mascote (a coruja de chapéu, animada), favicon e paleta nova em todo o painel: azul-marinho das penas, laranja do bico e creme do rosto. Tema claro e escuro. |
| 🛒 **Shopee Afiliados pela Open API** | Página **Shopee** com busca de produtos por nome ou lista mostrando a comissão em R$, **coleta automática** com filtros (desconto, comissão, nota, vendas, preço e nichos), teste/conversão de link para o link oficial `s.shopee.com.br` e relatório de comissões. A coleta roda junto do coletor de 20 s. |
| 📢 **@todos nos grupos** | Em cada grupo dá para chamar todo mundo (fura o modo silencioso e gera notificação): **desligado**, **em toda oferta** ou **só em horários escolhidos** (ex.: 09:00, 12:00, 19:00, uma vez por horário). Texto do chamado editável. Marca todos os participantes; se o número for admin, usa a menção nativa do WhatsApp. |
| 🔄 **Botão "Atualizar sistema"** | No próprio painel: procura novidades no seu GitHub, mostra a lista e atualiza com um clique (backup do banco, download, reinstalação só do que mudou, build e religa sozinho). Acompanha o andamento na tela e guarda um registro em `dados/atualizacao.log`. |
| 🪟 **Atalhos do Windows** | `Iniciar OD Oferta.bat`, `Atualizar OD Oferta.bat`, `Exportar historico.bat`, `Importar historico.bat` e `Iniciar junto com o Windows.bat`. Instalam o que falta, fazem o build de produção quando o código muda e param só o sistema daquela pasta. |
| 💼 **Levar para outro computador** | Exporta um `.zip` com o histórico (banco, sessão do WhatsApp e `.env`, fora do Git) e importa no outro PC. Pasta copiada ou baixada em ZIP (sem `.git`) é ligada ao GitHub sozinha na primeira atualização, sem perder dados. |
| 📱 **QR Code do WhatsApp que sempre gera** | Busca a versão atual do WhatsApp Web direto da fonte (o WhatsApp recusa versões antigas com "Connection Failure"). Sessão que nunca leu o QR não fica presa em "reconectando", e o botão **Gerar QR** passa na frente de qualquer reconexão agendada. |
| 🎨 **Personalizar (marca própria)** | Em **Personalizar**, quem instala escolhe o nome do sistema, o mascote (PNG, JPG, WebP ou GIF animado) e as cores (paletas prontas ou livres). Tudo fica em `dados/`, fora do Git: atualizar nunca apaga, e o **Exportar histórico** leva junto para outro PC. |
| 📸 **Oferta só com foto** | Nenhuma oferta sai sem foto: o painel confere a foto antes de cada envio e, se faltar, busca na página do produto. O Story 9:16 também sai com a foto. |
| 🛡️ **Estabilidade 24h** | O coordenador religa o painel e o WhatsApp se caírem **ou travarem** (checagem de saúde a cada minuto) e grava tudo em `dados/logs/od-oferta.log`. Um supervisor no WhatsApp garante que nenhuma conta com sessão salva fique parada, e a busca da versão do WhatsApp Web tem prazo (antes podia pendurar a reconexão sem internet). No Windows, o PC não dorme enquanto o sistema roda. |
| 🐧 **Servidor Linux e celular** | Scripts em `scripts/linux/` para VPS (serviço no systemd) e celular Android (Ubuntu no Termux): instalar, rodar, parar e atualizar, inclusive pelo botão do painel. Guia: [INSTALAR-NO-LINUX.md](INSTALAR-NO-LINUX.md). |
| 🧰 **Instalação mais robusta** | Reinstala dependências quando os pacotes mudam (marcador por assinatura dos `package.json`), roda o atualizador com ambiente limpo (sem herdar variáveis do Next) e libera os scripts de instalação do Baileys no npm 11. |

### Base do sistema

- **Fontes de ofertas:** agregadores por nicho (desligados por padrão), canais do Telegram sem login, grupos de WhatsApp espelhados, Shopee Open API e extensão do Chrome (captura em 1 clique em qualquer loja).
- **Troca de link de afiliado:** Amazon, Mercado Livre, Shopee, AliExpress e Awin, com extrator que descobre a sua tag a partir de um link.
- **Esteira & Fila por grupo:** cada grupo com a sua esteira, horários, limite por dia, nichos e faixa de preço. **Piloto automático** e **modo teste** (nada sai de verdade até você desligar).
- **WhatsApp por QR Code** (Baileys) com **várias contas**, envio com prazo, reconexão automática, vigia de conexão "zumbi" e trava anti-ban.
- **Telegram**, **Vitrine web** e **Outras redes** (Instagram story, X, Threads, Bluesky, Mastodon, Facebook e LinkedIn via Buffer).
- **Radar de cupons**, **artes** de story e de cupom geradas na hora, **rastreamento de cliques** com link próprio e **CRM** de quem pede alerta no privado.
- **API para agentes** (`/api/v1`) com tokens.

## Começar

### Windows (recomendado)

Precisa do [Node.js 22.5+](https://nodejs.org) e do [Git](https://git-scm.com):

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
cd $HOME\Documents
git clone https://github.com/zoiooflula-oss/ofertashopee.git od-oferta
```

Abra a pasta `od-oferta` e dê dois cliques em **Iniciar OD Oferta.bat**. Na primeira vez ele instala tudo e
abre **http://localhost:3000/instalar**: crie a sua conta e siga os passos (WhatsApp, afiliados, fontes).
O guia completo dos atalhos está em [COMO-USAR-NO-WINDOWS.md](COMO-USAR-NO-WINDOWS.md).

### Servidor Linux (VPS) ou celular Android

Guia completo em [INSTALAR-NO-LINUX.md](INSTALAR-NO-LINUX.md). Em resumo:

```bash
git clone https://github.com/zoiooflula-oss/ofertashopee.git od-oferta
cd od-oferta
bash scripts/linux/instalar.sh
```

### Mac / Linux (computador)

```bash
git clone https://github.com/zoiooflula-oss/ofertashopee.git od-oferta
cd od-oferta
./instalar.sh
```

> Na mão: `npm install`, depois `cd servicos/whatsapp && npm install && cd ../..` e `npm run tudo`.

## Atualizar

No painel: **Atualizar sistema → Procurar atualização → Atualizar agora**. Ou dê dois cliques em
**Atualizar OD Oferta.bat**. As atualizações vêm **só deste repositório**. Antes de mexer em qualquer coisa
ele faz backup do banco em `backups\`. Se algo der errado, para sem alterar nada e mostra o motivo.

## Tags de afiliado

| Loja | O que colar | Como o link sai |
| --- | --- | --- |
| Amazon | sua tag (`seunome-20`) | `amazon.com.br/dp/ID?tag=seunome-20` |
| Mercado Livre | `matt_word:matt_tool` (ou o link longo do Gerador de Links) | `?matt_word=seuusuario&matt_tool=12345678` |
| Shopee | AppID + Secret da Open API (recomendado) ou o Affiliate ID | link curto oficial `s.shopee.com.br/...` (sem API: `utm_source=an_<ID>`) |
| AliExpress | sua `aff_short_key` do Portals | deep link oficial `s.click.aliexpress.com/deep_link.htm` |
| Awin | seu Publisher ID | troca o `awinaffid` mantendo a loja (`awinmid`) |

Cole em **Contas de Afiliado**. Não sabe qual é a sua? Gere um link no portal da loja e cole no **extrator**.

> **Mercado Livre precisa dos dois:** `matt_word` (seu usuário) **e** `matt_tool` (o ID).

## Agentes e API

1. **Conexões → API do Sistema & Tokens → Novo token** (um por agente).
2. Use sempre o header `Authorization: Bearer po_live_...`.

| Método | Rota | Faz |
| --- | --- | --- |
| `GET` | `/api/v1/status` | saúde da operação, WhatsApp conectados e contadores |
| `GET` | `/api/v1/grupos` | grupos do WhatsApp conectados |
| `GET` / `POST` | `/api/v1/ofertas` | lista ou manda ofertas novas para o catálogo |
| `POST` | `/api/v1/disparar` | dispara uma oferta nos grupos escolhidos |
| `GET` / `POST` | `/api/v1/cupons` | lista ou cadastra cupons no Radar |

## Subir em produção

### VPS (Ubuntu/Debian)

O painel escuta só em `127.0.0.1:3000`. Para abrir no navegador, use um proxy com HTTPS na frente.

```bash
./instalar.sh
cp .env.example .env             # coloque o seu domínio em NEXT_PUBLIC_APP_URL
npm i -g pm2 && pm2 start "npm run producao" --name od-oferta && pm2 save
```

Proxy com HTTPS automático usando o [Caddy](https://caddyserver.com):

```
ofertas.seudominio.com.br {
  reverse_proxy 127.0.0.1:3000
}
```

> **Não** abra a porta 3000 no firewall e **não** rode `npm run dev` / `npm run tudo` na VPS.

### Docker

```bash
docker compose up -d --build
```

O WhatsApp por QR precisa de uma máquina ligada o tempo todo: seu computador, uma VPS ou um celular (veja [INSTALAR-NO-LINUX.md](INSTALAR-NO-LINUX.md)).

## Comandos

| Comando | Faz |
| --- | --- |
| `npm run tudo` | painel + WhatsApp + coletor de 20 s + piloto automático |
| `npm run producao` | o mesmo, com build de produção |
| `npm run dev` | só o painel, em desenvolvimento |
| `npm run resetar-conta` | esqueceu a senha: apaga só o login (tags, ofertas e WhatsApp ficam) |
| `npm run typecheck` | confere os tipos |
| `npm test` | roda os testes |

## Problemas comuns

- **WhatsApp não gera QR:** atualize o sistema (a versão atual busca a versão certa do WhatsApp Web sozinha). Se o npm 11 bloquear scripts, rode em `servicos/whatsapp`: `npm approve-scripts --allow-scripts-pending` e `npm install`.
- **`node:sqlite` não encontrado:** o Node precisa ser 22.5 ou mais novo (`node -v`).
- **Nenhuma oferta chegando:** veja se há fonte ativa em **Fontes & Espelho** e clique em **Ofertas → Sincronizar agora**.
- **"O link dessa oferta não tem a SUA tag":** a tag daquela loja está vazia ou incompleta em **Contas de Afiliado**.
- **Esqueci a senha:** `npm run resetar-conta` e crie a conta de novo em `/instalar`.
- **Mesmo WhatsApp em dois computadores:** desconecta os dois. Deixe o sistema ligado em um só.

## Privacidade

- Tudo fica na pasta `dados/` (SQLite) e as sessões do WhatsApp em `servicos/whatsapp/.sessao*`. As duas estão no `.gitignore`.
- Senha com `scrypt` e sessão em cookie `HttpOnly` assinado. Toda a API exige login ou token.
- Painel, coletor e WhatsApp conversam com um segredo local (`dados/segredo-interno`) que nunca sai da sua máquina.

## Estrutura

```
src/app/(painel)    telas do painel
src/app/instalar    instalação guiada (conta, WhatsApp, afiliados, fontes)
src/app/api/v1      API dos agentes
src/lib             regras: coletor, parser, troca de link, disparo, grupos, Shopee, banco
servicos/whatsapp   WhatsApp por QR code (Baileys), disparo, @todos e espelho
extensao-chrome/    extensão para capturar oferta direto da loja
scripts/tudo.mjs    sobe tudo junto + coletor de 20 s + piloto
scripts/windows/    atalhos do Windows (iniciar, atualizar, exportar, importar)
public/marca/       a coruja (animada e estática)
```

## Termos de uso

Ao usar o OD Oferta você aceita os **[Termos de uso](TERMOS.md)**. Cada um é responsável pelo próprio grupo:
o que divulga, as regras dos programas de afiliados e das plataformas (inclusive o risco de banimento no WhatsApp),
a LGPD e os termos dos sites de terceiros que ligar como fonte.

## Créditos e licença

Licença **MIT** ([LICENSE](LICENSE)). O OD Oferta é uma distribuição derivada do
[Pega Oferta](https://github.com/matheusmongarde/pega-oferta), de Matheus Mongarde & comunidade. O aviso de
copyright original é mantido, como a licença pede.
