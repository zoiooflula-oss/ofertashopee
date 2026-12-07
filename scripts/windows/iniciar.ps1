# Liga o OD Oferta em modo de producao e abre o painel no navegador.
param([switch]$SemNavegador)

. (Join-Path $PSScriptRoot "comum.ps1")
$Host.UI.RawUI.WindowTitle = "OD Oferta - rodando (nao feche esta janela)"

Escrever-Titulo "OD OFERTA  |  Iniciando"

# Troca de nome (Pega Oferta -> OD Oferta): o atalho antigo de "iniciar com o Windows" apontava
# para "Iniciar Pega Oferta.bat", que nao existe mais. Recria com o nome novo, uma vez so.
try {
  $startup = [Environment]::GetFolderPath("Startup")
  $antigo = Join-Path $startup "Pega Oferta.lnk"
  if (Test-Path $antigo) {
    $sh = New-Object -ComObject WScript.Shell
    $lnk = $sh.CreateShortcut((Join-Path $startup "OD Oferta.lnk"))
    $lnk.TargetPath = Join-Path $Raiz "Iniciar OD Oferta.bat"
    $lnk.WorkingDirectory = $Raiz
    $lnk.WindowStyle = 7
    $lnk.Description = "Liga o OD Oferta"
    $lnk.Save()
    Remove-Item $antigo -Force
    Ok "Atalho de iniciar com o Windows atualizado para o OD Oferta."
  }
} catch { }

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
