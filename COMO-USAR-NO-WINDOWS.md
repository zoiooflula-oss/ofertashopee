# OD Oferta no Windows — guia rápido

O OD Oferta é a **sua distribuição** do sistema: fica no seu GitHub privado e as atualizações
vêm só de lá (botão **Atualizar sistema** no painel ou o atalho **Atualizar OD Oferta.bat**).

## Os atalhos

| Atalho | Para que serve |
| --- | --- |
| **Iniciar OD Oferta.bat** | Liga o sistema e abre o painel em http://localhost:3000. Deixe a janela aberta (pode minimizar): fechar desliga o sistema. |
| **Atualizar OD Oferta.bat** | Faz backup, baixa a versão mais nova do seu GitHub, refaz o painel e liga o sistema de novo. |
| **Exportar historico.bat** | Gera um `.zip` com todo o histórico (ofertas, grupos, tags, chaves e WhatsApp) na pasta `exportacoes`. |
| **Importar historico.bat** | Restaura esse `.zip` em outro computador. |
| **Iniciar junto com o Windows.bat** | Liga/desliga o sistema abrir sozinho quando você entra no Windows. |

> O histórico **não vai para o GitHub** de propósito: ele tem a sessão do WhatsApp e as suas chaves.
> Leve o `.zip` no pendrive ou Google Drive e não compartilhe.

## Mudar para outro computador

**No computador antigo**

1. Dê dois cliques em **Exportar historico.bat**. Ele desliga o sistema e abre a pasta com o arquivo
   `historico-od-oferta-AAAAMMDD-HHMM.zip`.
2. Copie esse arquivo para um pendrive ou Google Drive.
3. **Não ligue mais o sistema aqui.** O mesmo WhatsApp em dois computadores desconecta os dois.

**No computador novo**

1. Instale o Node.js e o Git. No PowerShell:
   ```powershell
   winget install OpenJS.NodeJS.LTS
   winget install Git.Git
   ```
   (ou baixe em https://nodejs.org e https://git-scm.com). Feche e abra o PowerShell depois.
2. Baixe o sistema do seu GitHub (vai abrir o login do GitHub na primeira vez — pode entrar com o Google):
   ```powershell
   cd $HOME\Documents
   git clone https://github.com/zoiooflula-oss/ofertashopee.git od-oferta
   ```
3. Abra a pasta `Documents\od-oferta` e dê dois cliques em **Importar historico.bat**. Escolha o `.zip`.
4. Dê dois cliques em **Iniciar OD Oferta.bat**. Na primeira vez ele instala tudo e prepara o painel
   (uns 5 minutos). Depois abre o painel já com a sua conta, ofertas e WhatsApp conectado.
5. (Opcional) **Iniciar junto com o Windows.bat** para ligar sozinho.

## Atualizar

No painel, abra **Atualizar sistema** → **Atualizar agora** (ou dê dois cliques em **Atualizar OD Oferta.bat**).

- Antes de tudo ele faz backup do banco em `backups\`.
- Baixa a versão mais nova do seu GitHub, reinstala o que mudou, refaz o painel e liga o sistema de novo.
- Se algo der errado, ele para **sem mexer em nada** e mostra o motivo no painel.

## Deixar rodando sem parar

- Desligue a suspensão automática: **Configurações → Sistema → Energia → Tela e suspensão → Nunca**.
- Se o computador dormir, o WhatsApp desconecta e os envios param.

## Problemas comuns

- **"Node.js nao encontrado" / "Git nao encontrado"**: instale como no passo 1 e abra o atalho de novo.
- **Esqueci a senha do painel**: na pasta do sistema, rode `npm run resetar-conta` (apaga só o login).
- **Voltar um backup**: os backups ficam em `backups\`. Com o sistema desligado, copie o
  `pega-oferta.db` do backup para a pasta `dados\` (apague antes `dados\pega-oferta.db-wal` e `-shm`).
