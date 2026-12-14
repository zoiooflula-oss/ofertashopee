# Gera um arquivo .zip com TODO o historico deste computador:
# banco (ofertas, grupos, tags, configuracoes, chaves da Shopee), sessao do WhatsApp e .env.
# Esse arquivo NAO vai para o GitHub: leve no pendrive ou Google Drive.

. (Join-Path $PSScriptRoot "comum.ps1")
$Host.UI.RawUI.WindowTitle = "OD Oferta - exportar historico"

Escrever-Titulo "OD OFERTA  |  Exportar historico"

try {
  Conferir-Node
  if (-not (Test-Path (Join-Path $Raiz "dados\pega-oferta.db"))) { throw "Nao ha banco de dados neste computador." }

  Aviso "O sistema vai ser desligado para copiar o WhatsApp com seguranca."
  if (Parar-Sistema) { Ok "Sistema parado." }

  $carimbo = Get-Date -Format "yyyyMMdd-HHmm"
  $temp = Join-Path $env:TEMP "od-oferta-export-$carimbo"
  if (Test-Path $temp) { Remove-Item $temp -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $temp | Out-Null

  Passo "Copiando o banco de dados..."
  Backup-Banco (Join-Path $temp "dados") | Out-Null
  # Identidade (nome, mascote e cores escolhidos em Personalizar)
  $ident = Join-Path $Raiz "dados\identidade"
  if (Test-Path $ident) { Copy-Item $ident (Join-Path $temp "dados") -Recurse -Force }

  Passo "Copiando a conexao do WhatsApp..."
  $wa = Join-Path $Raiz "servicos\whatsapp"
  $destWa = Join-Path $temp "servicos\whatsapp"
  New-Item -ItemType Directory -Force -Path $destWa | Out-Null
  Get-ChildItem $wa -Force | Where-Object {
    $_.Name -like ".sessao*" -or $_.Name -in @(".instancias.json", ".espelho.json")
  } | ForEach-Object { Copy-Item $_.FullName $destWa -Recurse -Force }

  $env = Join-Path $Raiz ".env"
  if (Test-Path $env) { Copy-Item $env $temp -Force }

  Set-Content -Path (Join-Path $temp "LEIA-ME.txt") -Encoding ASCII -Value @(
    "Historico do OD Oferta exportado em $(Get-Date -Format 'dd/MM/yyyy HH:mm').",
    "Contem senhas, chaves e a sessao do WhatsApp: guarde em lugar seguro e nao compartilhe.",
    "Para usar: no outro computador, rode 'Importar historico.bat' e escolha este arquivo."
  )

  $saidaDir = Join-Path $Raiz "exportacoes"
  New-Item -ItemType Directory -Force -Path $saidaDir | Out-Null
  $zip = Join-Path $saidaDir "historico-od-oferta-$carimbo.zip"
  Passo "Compactando..."
  Compress-Archive -Path (Join-Path $temp "*") -DestinationPath $zip -Force
  Remove-Item $temp -Recurse -Force

  $mb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
  Write-Host ""
  Ok "Historico exportado: exportacoes\$(Split-Path $zip -Leaf)  ($mb MB)"
  Write-Host ""
  Aviso "Esse arquivo tem suas senhas, chaves e o WhatsApp. Nao mande para ninguem."
  Aviso "Se for mudar de computador, NAO ligue mais o sistema aqui depois de importar no outro:"
  Write-Host "     o mesmo WhatsApp em dois computadores ao mesmo tempo desconecta os dois."
  Start-Process explorer.exe "/select,`"$zip`""
} catch {
  Falha $_.Exception.Message
}
Pausar
