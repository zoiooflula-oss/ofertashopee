# Liga ou desliga o "Iniciar OD Oferta" junto com o Windows (atalho na pasta Inicializar).

. (Join-Path $PSScriptRoot "comum.ps1")
$Host.UI.RawUI.WindowTitle = "OD Oferta - iniciar com o Windows"

Escrever-Titulo "OD OFERTA  |  Iniciar com o Windows"

$startup = [Environment]::GetFolderPath("Startup")
$atalho = Join-Path $startup "OD Oferta.lnk"

if (Test-Path $atalho) {
  $resp = Read-Host "  Hoje o sistema liga junto com o Windows. Desligar isso? (S/N)"
  if ($resp -match "^[sS]") {
    Remove-Item $atalho -Force
    Ok "Pronto: o sistema nao liga mais sozinho."
  }
} else {
  $sh = New-Object -ComObject WScript.Shell
  $lnk = $sh.CreateShortcut($atalho)
  $lnk.TargetPath = Join-Path $Raiz "Iniciar OD Oferta.bat"
  $lnk.WorkingDirectory = $Raiz
  $lnk.WindowStyle = 7  # minimizado
  $lnk.Description = "Liga o OD Oferta"
  $lnk.Save()
  Ok "Pronto: o OD Oferta liga sozinho (minimizado) quando voce entrar no Windows."
  Aviso "Lembre de desligar a suspensao automatica do PC (Configuracoes > Sistema > Energia)."
}
Pausar
