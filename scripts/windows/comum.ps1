# Funcoes usadas pelos atalhos do Windows (Iniciar, Atualizar, Exportar, Importar).
# Mensagens sem acento de proposito: o PowerShell 5.1 do Windows nem sempre le UTF-8.

# Comandos do PowerShell param no primeiro erro; programas externos (git, npm) sao conferidos
# pelo codigo de saida (no PowerShell 5.1, "Stop" trata qualquer aviso do git como erro).
$ErrorActionPreference = "Continue"
$PSDefaultParameterValues = @{ "*:ErrorAction" = "Stop" }
# Quando o botao "Atualizar sistema" do painel abre estes scripts, vem junto o ambiente do servidor
# em producao (NODE_ENV, __NEXT_PRIVATE_*, npm_*). Isso quebra o "npm install" e o "next build".
Get-ChildItem Env: | Where-Object {
  $_.Name -eq "NODE_ENV" -or $_.Name -eq "NEXT_RUNTIME" -or $_.Name -eq "PORT" -or
  $_.Name -like "__NEXT*" -or $_.Name -like "NEXT_PRIVATE*" -or $_.Name -like "npm_*"
} | ForEach-Object { Remove-Item -LiteralPath ("Env:" + $_.Name) -ErrorAction SilentlyContinue }

$Raiz = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $Raiz

$RepoAutor = "https://github.com/matheusmongarde/pega-oferta.git"
# Sua versao (com as suas melhorias). Usado para ligar ao Git uma pasta que foi copiada.
$RepoSeu = "https://github.com/zoiooflula-oss/ofertashopee.git"

function Eh-Repositorio-Git {
  cmd /c "git rev-parse --is-inside-work-tree >nul 2>&1"
  return ($LASTEXITCODE -eq 0)
}

function Garantir-Repositorio-Git {
  # Pasta copiada ou baixada em ZIP nao tem o .git: liga ao seu GitHub sem mexer nos dados.
  # So os arquivos do sistema viram a versao do GitHub; dados\, sessao do WhatsApp, .env,
  # backups e node_modules nao estao no Git e ficam como estao.
  if (Eh-Repositorio-Git) { return }
  Aviso "Esta pasta nao foi baixada pelo Git. Ligando ao seu GitHub (dados e WhatsApp ficam intactos)..."
  git init -q
  if ($LASTEXITCODE -ne 0) { throw "Nao consegui preparar o Git nesta pasta." }
  git remote add origin $RepoSeu 2>$null
  git fetch origin main
  if ($LASTEXITCODE -ne 0) {
    Remove-Item -Recurse -Force (Join-Path $Raiz ".git") -ErrorAction SilentlyContinue
    throw "Nao consegui baixar do seu GitHub (internet ou login). Nada foi alterado."
  }
  git reset -q --hard origin/main
  if ($LASTEXITCODE -ne 0) { throw "Nao consegui colocar a versao do GitHub nesta pasta." }
  git branch -q -M main
  git branch -q --set-upstream-to=origin/main main
  Ok "Pasta ligada ao seu GitHub."
}

function Garantir-Identidade-Git {
  # Juntar as novidades do autor cria um commit: o Git precisa de um nome
  $nome = git config user.name
  if (-not $nome) {
    git config user.name "zoiooflula-oss"
    git config user.email "zoiooflula-oss@users.noreply.github.com"
  }
}

function Escrever-Titulo([string]$texto) {
  Write-Host ""
  Write-Host "  =========================================================" -ForegroundColor DarkYellow
  Write-Host "     $texto" -ForegroundColor Yellow
  Write-Host "  =========================================================" -ForegroundColor DarkYellow
  Write-Host ""
}

function Passo([string]$texto) { Write-Host "  > $texto" -ForegroundColor Cyan }
function Ok([string]$texto) { Write-Host "  OK  $texto" -ForegroundColor Green }
function Aviso([string]$texto) { Write-Host "  !!  $texto" -ForegroundColor Yellow }
function Falha([string]$texto) { Write-Host "  XX  $texto" -ForegroundColor Red }

function Pausar {
  Write-Host ""
  Read-Host "  Aperte ENTER para fechar" | Out-Null
}

function Exigir-Programa([string]$nome, [string]$wingetId, [string]$site) {
  if (Get-Command $nome -ErrorAction SilentlyContinue) { return }
  Falha "$nome nao encontrado neste computador."
  Write-Host "     Instale com:  winget install $wingetId"
  Write-Host "     ou baixe em:  $site"
  Write-Host "     Depois feche e abra este atalho de novo."
  Pausar
  exit 1
}

function Conferir-Node {
  Exigir-Programa "node" "OpenJS.NodeJS.LTS" "https://nodejs.org"
  $versao = (node -v).TrimStart("v").Split(".")
  if ([int]$versao[0] -lt 22 -or ([int]$versao[0] -eq 22 -and [int]$versao[1] -lt 5)) {
    Falha "Node.js $(node -v) e antigo. Precisa ser 22.5 ou mais novo."
    Write-Host "     Atualize com:  winget upgrade OpenJS.NodeJS.LTS"
    Pausar
    exit 1
  }
}

function Rodar([string]$comando) {
  # Roda um comando de terminal e para tudo se der erro
  # Saida passa pelo PowerShell para entrar no registro (Start-Transcript) do atualizador
  cmd /c "$comando 2>&1" | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "Falhou: $comando" }
}

function Sistema-Rodando {
  $c = Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
  return [bool]$c
}

function Parar-Sistema {
  $ids = Get-NetTCPConnection -State Listen -LocalPort 3000, 4320 -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique
  $parou = $false
  $todos = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)
  foreach ($id in $ids) {
    $proc = $todos | Where-Object { $_.ProcessId -eq $id } | Select-Object -First 1
    # So mexe no que e DESTA pasta (o painel e o WhatsApp tem o caminho da pasta no comando)
    if (-not $proc -or $proc.CommandLine -notlike "*$Raiz*") { continue }
    # Sobe na arvore ate o coordenador (node scripts/tudo.mjs) que ligou este processo
    $pai = $todos | Where-Object { $_.ProcessId -eq $proc.ParentProcessId } | Select-Object -First 1
    for ($n = 0; $pai -and $n -lt 6; $n++) {
      if ($pai.CommandLine -like "*tudo.mjs*") {
        Stop-Process -Id $pai.ProcessId -Force -ErrorAction SilentlyContinue
        break
      }
      $pai = $todos | Where-Object { $_.ProcessId -eq $pai.ParentProcessId } | Select-Object -First 1
    }
    Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
    $parou = $true
  }
  if ($parou) { Start-Sleep -Seconds 2 }
  return $parou
}

function Backup-Banco([string]$destino) {
  # Copia segura do banco (funciona com o sistema ligado ou desligado)
  $db = Join-Path $Raiz "dados\pega-oferta.db"
  if (-not (Test-Path $db)) { return $false }
  New-Item -ItemType Directory -Force -Path $destino | Out-Null
  node (Join-Path $PSScriptRoot "backup-banco.mjs") $db (Join-Path $destino "pega-oferta.db")
  if ($LASTEXITCODE -ne 0) { throw "Falha ao copiar o banco." }
  $segredo = Join-Path $Raiz "dados\segredo-interno"
  if (Test-Path $segredo) { Copy-Item $segredo $destino -Force }
  return $true
}

function Assinatura-Pacotes([string]$pasta) {
  # Muda quando package.json ou package-lock.json mudam (atualizacao trouxe dependencia nova)
  $partes = foreach ($n in @("package.json", "package-lock.json")) {
    $f = Join-Path $pasta $n
    if (Test-Path $f) { (Get-FileHash $f -Algorithm SHA256).Hash }
  }
  return ($partes -join "-")
}

function Instalar-Em([string]$pasta, [string]$texto, [switch]$Forcar) {
  $marca = Join-Path $pasta "node_modules\.pega-instalado"
  $assinatura = Assinatura-Pacotes $pasta
  $igual = (Test-Path $marca) -and ((Get-Content $marca -Raw).Trim() -eq $assinatura)
  if ($Forcar -or -not $igual) {
    Passo $texto
    Push-Location $pasta
    try { Rodar "npm install --no-audit --no-fund" } finally { Pop-Location }
    Set-Content -Path $marca -Value $assinatura -Encoding ASCII
  }
}

function Instalar-Dependencias([switch]$Forcar) {
  Instalar-Em $Raiz "Instalando dependencias do painel (pode levar alguns minutos)..." -Forcar:$Forcar
  Instalar-Em (Join-Path $Raiz "servicos\whatsapp") "Instalando o motor do WhatsApp..." -Forcar:$Forcar
}

function Commit-Atual {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return "sem-git" }
  $r = git rev-parse HEAD
  if ($LASTEXITCODE -ne 0 -or -not $r) { return "sem-git" }
  return "$r".Trim()
}

function Garantir-Build([switch]$Forcar) {
  # Refaz o build quando o codigo mudou (marcador .next/BUILD_COMMIT)
  $marca = Join-Path $Raiz ".next\BUILD_COMMIT"
  $atual = Commit-Atual
  $temBuild = Test-Path (Join-Path $Raiz ".next\BUILD_ID")
  $mesmo = (Test-Path $marca) -and ((Get-Content $marca -Raw).Trim() -eq $atual)
  if ($Forcar -or -not $temBuild -or -not $mesmo) {
    Passo "Preparando o painel (build de producao, 1 a 3 minutos)..."
    # Tipos gerados de paginas que nao existem mais (ex.: uma aba removida) quebram o build
    $tipos = Join-Path $Raiz ".next\types"
    if (Test-Path $tipos) { Remove-Item $tipos -Recurse -Force -ErrorAction SilentlyContinue }
    try {
      Rodar "npm run build"
    } catch {
      # Segunda chance com a pasta .next zerada (sobras de build antigo ou arquivo preso)
      Aviso "O build falhou. Limpando a pasta .next e tentando de novo..."
      Start-Sleep -Seconds 2
      Remove-Item (Join-Path $Raiz ".next") -Recurse -Force -ErrorAction SilentlyContinue
      Rodar "npm run build"
    }
    Set-Content -Path $marca -Value $atual -Encoding ASCII
  }
}
