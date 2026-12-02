# Liga o Pega Oferta em modo de producao e abre o painel no navegador.
param([switch]$SemNavegador)

. (Join-Path $PSScriptRoot "comum.ps1")
$Host.UI.RawUI.WindowTitle = "Pega Oferta - rodando (nao feche esta janela)"

Escrever-Titulo "PEGA OFERTA  |  Iniciando"

try {
  Conferir-Node
  if (Sistema-Rodando) {
    Ok "O sistema ja esta rodando. Abrindo o painel..."
    if (-not $SemNavegador) { Start-Process "http://localhost:3000" }
    Start-Sleep -Seconds 3
    exit 0
  }

  Instalar-Dependencias
  Garantir-Build

  Ok "Tudo pronto. Painel em http://localhost:3000"
  Aviso "Deixe esta janela aberta (pode minimizar). Fechar a janela desliga o sistema."
  Write-Host ""

  if (-not $SemNavegador) {
    Start-Job -ScriptBlock {
      for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Seconds 2
        if (Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue) {
          Start-Process "http://localhost:3000"
          break
        }
      }
    } | Out-Null
  }

  node scripts/tudo.mjs --producao
} catch {
  Falha $_.Exception.Message
  Pausar
  exit 1
}
