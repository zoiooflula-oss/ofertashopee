# Atualiza o Pega Oferta sem perder nada:
#  1. para o sistema e faz backup do banco
#  2. baixa o que estiver no SEU repositorio (origin)
#  3. junta as novidades do autor original (remote "autor") com as suas melhorias
#  4. reinstala, refaz o build, envia para o seu GitHub e liga o sistema de novo
#
# -Automatico: chamado pelo botao "Atualizar sistema" do painel. Nao pergunta nada e
# liga o sistema de novo no fim. O andamento fica em dados\atualizacao.json (o painel le).
param([switch]$Automatico)

. (Join-Path $PSScriptRoot "comum.ps1")

$ArquivoStatus = Join-Path $Raiz "dados\atualizacao.json"
$inicioIso = (Get-Date).ToUniversalTime().ToString("o")
function Gravar-Status([string]$estado, [string]$etapa, [string]$mensagem = "") {
  try {
    $dados = [ordered]@{
      estado = $estado; etapa = $etapa; mensagem = $mensagem; automatico = [bool]$Automatico
      inicio = $inicioIso; atualizado_em = (Get-Date).ToUniversalTime().ToString("o")
      commit = (Commit-Atual)
    }
    New-Item -ItemType Directory -Force -Path (Split-Path $ArquivoStatus) | Out-Null
    # UTF-8 sem BOM (o painel le com JSON.parse)
    [IO.File]::WriteAllText($ArquivoStatus, ($dados | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding($false)))
  } catch { }
}
Gravar-Status "rodando" "Comecando"
# Registro completo desta atualizacao (para descobrir o motivo se algo falhar)
$ArquivoLog = Join-Path $Raiz "dados\atualizacao.log"
try { Start-Transcript -Path $ArquivoLog -Force | Out-Null } catch { }
$Host.UI.RawUI.WindowTitle = "Pega Oferta - atualizando"

Escrever-Titulo "PEGA OFERTA  |  Atualizacao"

$estavaRodando = $false
try {
  Conferir-Node
  Exigir-Programa "git" "Git.Git" "https://git-scm.com"
  Gravar-Status "rodando" "Conferindo o Git"
  Garantir-Repositorio-Git
  Garantir-Identidade-Git

  # Nada de alteracao solta no codigo: atualizar por cima poderia misturar as coisas
  $sujo = git status --porcelain --untracked-files=no
  if ($sujo) {
    Falha "Ha arquivos do sistema alterados e nao salvos no Git:"
    $sujo | ForEach-Object { Write-Host "       $_" }
    Write-Host "     Nada foi mexido. Peca ajuda ao Claude para salvar essas mudancas antes de atualizar."
    Gravar-Status "erro" "Conferindo arquivos" "Ha arquivos do sistema alterados e nao salvos no Git. Nada foi mexido. Peca ajuda ao Claude."
    if (-not $Automatico) { Pausar }
    exit 1
  }

  Gravar-Status "rodando" "Parando o sistema e fazendo backup"
  $estavaRodando = Parar-Sistema
  if ($estavaRodando) { Ok "Sistema parado para atualizar." }

  $pasta = Join-Path $Raiz ("backups\" + (Get-Date -Format "yyyyMMdd-HHmm") + "-antes-de-atualizar")
  if (Backup-Banco $pasta) { Ok "Backup do banco em backups\$(Split-Path $pasta -Leaf)" }

  $antes = Commit-Atual

  # Remote do autor original
  $remotes = git remote
  if ($remotes -notcontains "autor") {
    git remote add autor $RepoAutor
    Ok "Ligado ao repositorio do autor original."
  }

  Gravar-Status "rodando" "Baixando do seu GitHub"
  Passo "Baixando a versao salva no seu GitHub..."
  git pull --no-edit origin main
  if ($LASTEXITCODE -ne 0) { throw "Nao consegui baixar do seu GitHub (internet ou login)." }

  Passo "Buscando novidades do autor original..."
  git fetch autor
  if ($LASTEXITCODE -ne 0) { throw "Nao consegui falar com o GitHub do autor (internet)." }

  $novidades = git log --oneline "HEAD..autor/main"
  if ($novidades) {
    Write-Host ""
    Write-Host "  Novidades do autor:" -ForegroundColor White
    $novidades | ForEach-Object { Write-Host "     - $_" }
    Write-Host ""
    git merge --no-edit autor/main
    if ($LASTEXITCODE -ne 0) {
      git merge --abort
      Falha "As novidades do autor mexem nos mesmos trechos das suas melhorias."
      Gravar-Status "erro" "Juntando novidades do autor" "As novidades do autor mexem nos mesmos trechos das suas melhorias. Nada foi alterado. Peca ao Claude: 'junte as atualizacoes do autor no pega-oferta'."
      Write-Host "     NADA foi alterado: o sistema continua na versao anterior."
      Write-Host "     Peca ao Claude: 'junte as atualizacoes do autor no pega-oferta'."
      throw "conflito"
    }
    Ok "Novidades do autor juntadas com as suas melhorias."
  } else {
    Ok "Voce ja tem todas as novidades do autor."
  }

  $depois = Commit-Atual
  Gravar-Status "rodando" "Instalando e preparando o painel (1 a 5 minutos)"
  if ($antes -ne $depois) {
    Instalar-Dependencias -Forcar
    Garantir-Build -Forcar
  } else {
    Instalar-Dependencias
    Garantir-Build
  }

  # Envia o que este computador tem e o seu GitHub ainda nao (novidades do autor ou ajustes feitos aqui)
  $naoEnviados = git rev-list --count "origin/main..HEAD"
  if ([int]"$naoEnviados" -gt 0) {
    Passo "Salvando a versao nova no seu GitHub..."
    git push origin main
    if ($LASTEXITCODE -ne 0) { Aviso "Nao consegui enviar para o seu GitHub agora. Tente atualizar de novo mais tarde." }
    else { Ok "Seu GitHub esta atualizado." }
  }

  Ok "Atualizacao concluida."
  if ($antes -ne $depois) {
    Gravar-Status "concluido" "Pronto" "Sistema atualizado."
  } else {
    Gravar-Status "concluido" "Pronto" "Voce ja estava com a versao mais nova."
  }
} catch {
  if ($_.Exception.Message -ne "conflito") {
    Falha $_.Exception.Message
    Gravar-Status "erro" "Atualizando" "$($_.Exception.Message). Detalhes em dados\atualizacao.log"
  }
  Write-Host ""
}

try { Stop-Transcript | Out-Null } catch { }

if ($Automatico) {
  # Veio do painel: liga de novo sozinho (ele estava ligado quando o botao foi apertado)
  Passo "Ligando o sistema de novo..."
  Start-Process -FilePath (Join-Path $Raiz "Iniciar Pega Oferta.bat") -ArgumentList "-SemNavegador" -WorkingDirectory $Raiz -WindowStyle Minimized
  Start-Sleep -Seconds 3
  exit 0
}

Write-Host ""
$resp = Read-Host "  Ligar o sistema agora? (S/N)"
if ($resp -match "^[sS]") {
  Start-Process -FilePath (Join-Path $Raiz "Iniciar Pega Oferta.bat") -WorkingDirectory $Raiz
}
