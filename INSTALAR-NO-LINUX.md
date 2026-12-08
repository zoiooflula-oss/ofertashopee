# OD Oferta no Linux (VPS ou celular)

O OD Oferta roda 24h num servidor Linux: uma VPS (Ubuntu/Debian) ou um celular Android
com Ubuntu dentro do Termux. Os scripts ficam em `scripts/linux/`.

> **Importante:** a mesma conta de WhatsApp não pode rodar em dois lugares. Antes de ligar no
> servidor, **desligue o OD Oferta do computador** (feche a janela e tire do "iniciar com o Windows").
> Se os dois ficarem ligados, o WhatsApp derruba um e o outro sem parar.

---

## 1. Celular Android (Termux + Ubuntu)

### 1.1 Preparar o celular
1. Instale o **Termux** pelo **F-Droid** (a versão da Play Store é antiga e não funciona).
   Instale também o **Termux:Boot** (F-Droid), para ligar sozinho quando o celular reiniciar.
2. Nas configurações do Android, em **Bateria → Termux → Sem restrições**
   (sem isso o Android mata o sistema depois de alguns minutos com a tela apagada).
   Faça o mesmo para o Termux:Boot.
3. Deixe o celular **na tomada** e no **Wi-Fi**.

### 1.2 Instalar o Ubuntu dentro do Termux
No Termux:
```bash
pkg update -y && pkg upgrade -y
pkg install -y proot-distro git
termux-wake-lock
proot-distro install ubuntu
proot-distro login ubuntu
```
O `termux-wake-lock` impede o Android de "adormecer" o Termux. Ele mostra uma notificação fixa,
que deve ficar lá.

### 1.3 Instalar o OD Oferta (dentro do Ubuntu)
```bash
apt update && apt install -y git
git clone https://github.com/zoiooflula-oss/ofertashopee.git od-oferta
cd od-oferta
bash scripts/linux/instalar.sh
```
O script instala o Node 22, as dependências e prepara o painel. No celular o build leva de 5 a 15 minutos.

### 1.4 Ligar
```bash
bash scripts/linux/rodar.sh
```
O sistema fica rodando em segundo plano, e você pode fechar o terminal. Se cair, volta sozinho.

### 1.5 Ligar sozinho quando o celular reiniciar
No **Termux** (fora do Ubuntu):
```bash
mkdir -p ~/.termux/boot
cat > ~/.termux/boot/od-oferta.sh <<'EOF'
#!/data/data/com.termux/files/usr/bin/sh
termux-wake-lock
proot-distro login ubuntu -- bash -lc "cd ~/od-oferta && bash scripts/linux/rodar.sh"
EOF
chmod +x ~/.termux/boot/od-oferta.sh
```
Depois abra o app **Termux:Boot** uma vez, para o Android liberar.

---

## 2. VPS (Ubuntu ou Debian)

```bash
sudo apt update && sudo apt install -y git
git clone https://github.com/zoiooflula-oss/ofertashopee.git od-oferta
cd od-oferta
bash scripts/linux/instalar.sh
```
Na VPS o script cria o serviço `od-oferta` no systemd. Ele liga junto com o servidor, volta se cair
e nunca desiste de religar. Comandos úteis:
```bash
sudo systemctl status od-oferta      # esta rodando?
sudo systemctl restart od-oferta     # reiniciar
journalctl -u od-oferta -f           # log ao vivo
```
A VPS precisa de pelo menos **1 GB de RAM** (2 GB é o ideal). Com 1 GB, crie um swap de 2 GB
antes do build.

---

## 3. Abrir o painel

O painel escuta só dentro do aparelho (`127.0.0.1:3000`), que é o mais seguro. Para abrir de outro
aparelho, escolha uma destas opções:

**a) Tailscale (recomendado):** cria uma rede privada entre o seu PC e o servidor/celular, de graça.
Instale o Tailscale nos dois aparelhos (no celular, o app da Play Store) e, no `.env` do servidor:
```
PAINEL_HOST=0.0.0.0
PEGA_HOSTS_PERMITIDOS=100.x.y.z        # o IP que o Tailscale mostra para o servidor/celular
```

**b) Mesma rede Wi-Fi:** use as mesmas duas linhas, com o IP do celular na rede (ex.: `192.168.0.25`).
Abra no PC `http://192.168.0.25:3000`.

**c) Túnel SSH (VPS):** no seu PC, rode `ssh -L 3000:127.0.0.1:3000 usuario@ip-da-vps` e abra
`http://localhost:3000`.

Depois de mexer no `.env`, reinicie o OD Oferta: `bash scripts/linux/parar.sh && bash scripts/linux/rodar.sh`,
ou, na VPS, `sudo systemctl restart od-oferta`.

> Não deixe o painel aberto direto na internet sem HTTPS. Para isso, use um proxy (Caddy) com domínio.

---

## 4. Levar os dados do computador para o servidor

No Windows, rode **Exportar historico.bat**. Ele gera um ZIP com banco, configurações, tags e sessão do WhatsApp.
Copie o ZIP para o servidor e, dentro da pasta `od-oferta`, rode o bloco abaixo.
O `.env` do ZIP não é copiado de propósito, porque o do servidor tem outras configurações:
```bash
apt install -y unzip            # (VPS: sudo apt install -y unzip)
bash scripts/linux/parar.sh
unzip -o /caminho/historico-od-oferta-XXXX.zip -d /tmp/od-import
cp -r /tmp/od-import/dados/. dados/
cp -r /tmp/od-import/servicos/whatsapp/. servicos/whatsapp/
bash scripts/linux/rodar.sh
```
Se preferir começar do zero, basta abrir `/instalar` no painel e ler o QR Code de novo em **Conexões**.

---

## 5. Dia a dia

| O que | Comando |
|---|---|
| Ligar | `bash scripts/linux/rodar.sh` (VPS: já liga sozinho) |
| Desligar | `bash scripts/linux/parar.sh` |
| Atualizar | botão **Atualizar sistema** no painel, ou `bash scripts/linux/atualizar.sh` |
| Ver o log | `tail -f dados/logs/od-oferta.log` |

O log mostra tudo: quedas do WhatsApp e o motivo, religamentos, envios. Se algo cair com frequência,
mande as últimas linhas (`tail -n 200 dados/logs/od-oferta.log`) para análise.
