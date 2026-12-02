# Restaura o historico exportado de outro computador (arquivo historico-pega-oferta-*.zip).
param([string]$Arquivo)

. (Join-Path $PSScriptRoot "comum.ps1")
$Host.UI.RawUI.WindowTitle = "Pega Oferta - importar historico"

Escrever-Titulo "PEGA OFERTA  |  Importar historico"

try {
  Conferir-Node

  if (-not $Arquivo) {
    Add-Type -AssemblyName System.Windows.Forms
    $dlg = New-Object System.Windows.Forms.OpenFileDialog
    $dlg.Title = "Escolha o arquivo historico-pega-oferta-....zip"
    $dlg.Filter = "Historico do Pega Oferta (*.zip)|*.zip"
    $dlg.InitialDirectory = [Environment]::GetFolderPath("Desktop")
    if ($dlg.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { throw "Nenhum arquivo escolhido." }
    $Arquivo = $dlg.FileName
  }
  if (-not (Test-Path $Arquivo)) { throw "Arquivo nao encontrado: $Arquivo" }

  $temp = Join-Path $env:TEMP ("pega-oferta-import-" + (Get-Date -Format "yyyyMMddHHmmss"))
  Expand-Archive -Path $Arquivo -DestinationPath $temp -Force
  if (-not (Test-Path (Join-Path $temp "dados\pega-oferta.db"))) {
    Remove-Item $temp -Recurse -Force
    throw "Esse arquivo nao parece um historico do Pega Oferta (falta dados\pega-oferta.db)."
  }

  if (Parar-Sistema) { Ok "Sistema parado." }

  # Guarda o que ja existia aqui antes de substituir
  if (Test-Path (Join-Path $Raiz "dados\pega-oferta.db")) {
    $bk = Join-Path $Raiz ("backups\" + (Get-Date -Format "yyyyMMdd-HHmm") + "-antes-de-importar")
    New-Item -ItemType Directory -Force -Path $bk | Out-Null
    Copy-Item (Join-Path $Raiz "dados") $bk -Recurse -Force
    Ok "O banco que ja estava aqui foi guardado em backups\$(Split-Path $bk -Leaf)"
  }

  Passo "Restaurando o banco de dados..."
  $dados = Join-Path $Raiz "dados"
  New-Item -ItemType Directory -Force -Path $dados | Out-Null
  foreach ($extra in @("pega-oferta.db-wal", "pega-oferta.db-shm")) {
    $f = Join-Path $dados $extra
    if (Test-Path $f) { Remove-Item $f -Force }
  }
  Copy-Item (Join-Path $temp "dados\*") $dados -Recurse -Force

  Passo "Restaurando a conexao do WhatsApp..."
  $wa = Join-Path $Raiz "servicos\whatsapp"
  Get-ChildItem $wa -Force | Where-Object { $_.Name -like ".sessao*" } | Remove-Item -Recurse -Force
  $waOrigem = Join-Path $temp "servicos\whatsapp"
  if (Test-Path $waOrigem) { Copy-Item (Join-Path $waOrigem "*") $wa -Recurse -Force }
  Get-ChildItem $waOrigem -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -like ".*" } |
    ForEach-Object { Copy-Item $_.FullName $wa -Recurse -Force }

  $env = Join-Path $temp ".env"
  if (Test-Path $env) { Copy-Item $env $Raiz -Force }

  Remove-Item $temp -Recurse -Force
  Write-Host ""
  Ok "Historico importado: ofertas, grupos, tags, chaves e WhatsApp."
  Aviso "Nao ligue mais o sistema no computador antigo (o WhatsApp so pode ficar em um)."
  Write-Host ""
  $resp = Read-Host "  Ligar o sistema agora? (S/N)"
  if ($resp -match "^[sS]") {
    Start-Process -FilePath (Join-Path $Raiz "Iniciar Pega Oferta.bat") -WorkingDirectory $Raiz
  }
  exit 0
} catch {
  Falha $_.Exception.Message
}
Pausar
