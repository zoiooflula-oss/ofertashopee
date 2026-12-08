/**
 * Coordenador do OD Oferta: sobe o painel (Next.js) e o servico do WhatsApp, vigia os dois e
 * religa quem cair ou travar. Roda igual no Windows, no Linux (VPS) e no celular (Ubuntu no Termux).
 *
 * - Painel e WhatsApp caem sozinhos? Voltam em 5s, 10s, 20s... ate 1 min (zera depois de 10 min de pe).
 * - Processo vivo mas travado (nao responde)? Apos 3 checagens seguidas sem resposta, e reiniciado.
 * - Tudo vai para a tela e para dados/logs/od-oferta.log (gira em 5 MB, guarda 3 arquivos).
 * - Le o .env da pasta do projeto (PAINEL_HOST, PAINEL_PORTA, NEXT_PUBLIC_APP_URL...).
 */
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const raiz = process.cwd();
try {
  if (fs.existsSync(path.join(raiz, ".env"))) process.loadEnvFile(path.join(raiz, ".env"));
} catch (e) {
  console.log(`[tudo] .env com erro, ignorado: ${e instanceof Error ? e.message : e}`);
}

const producao = process.argv.includes("--producao") || process.env.PEGA_PRODUCAO === "1";
const waDir = path.join(raiz, "servicos", "whatsapp");
const dadosDir = process.env.PEGA_DADOS_DIR || path.join(raiz, "dados");
const PAINEL_HOST = (process.env.PAINEL_HOST || "127.0.0.1").trim();
const PAINEL_PORTA = Number(process.env.PAINEL_PORTA || process.env.PORT) || 3000;
const WA_PORTA = Number(process.env.WHATSAPP_PORT) || 4320;
// O coordenador e o WhatsApp falam com o painel sempre por dentro da maquina
const appUrl = (process.env.APP_URL || `http://127.0.0.1:${PAINEL_PORTA}`).replace(/\/+$/, "");
process.env.APP_URL = appUrl;

// ---------- Log em arquivo (alem da tela) ----------
const logDir = path.join(dadosDir, "logs");
const logArquivo = path.join(logDir, "od-oferta.log");
const LOG_MAX = 5 * 1024 * 1024;
let logTamanho = 0;
try {
  fs.mkdirSync(logDir, { recursive: true });
  logTamanho = fs.existsSync(logArquivo) ? fs.statSync(logArquivo).size : 0;
} catch {
  /* sem log em arquivo: segue so na tela */
}
function gravarLog(texto) {
  try {
    if (logTamanho > LOG_MAX) {
      for (let i = 2; i >= 1; i--) {
        const de = `${logArquivo}.${i}`;
        if (fs.existsSync(de)) fs.renameSync(de, `${logArquivo}.${i + 1}`);
      }
      fs.renameSync(logArquivo, `${logArquivo}.1`);
      logTamanho = 0;
    }
    fs.appendFileSync(logArquivo, texto);
    logTamanho += Buffer.byteLength(texto);
  } catch {
    /* disco cheio ou pasta sem permissao: nao derruba o sistema por causa do log */
  }
}
const semCor = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
function carimbo() {
  return new Date().toLocaleString("pt-BR", { timeZone: process.env.TZ || "America/Sao_Paulo" });
}
function log(msg) {
  const linha = `[tudo] ${carimbo()} ${msg}`;
  console.log(linha);
  gravarLog(linha + "\n");
}

// ---------- Segredo compartilhado entre painel, coletor e WhatsApp (dados/segredo-interno) ----------
function segredoInterno() {
  const doEnv = (process.env.PEGA_SEGREDO_INTERNO || "").trim();
  if (doEnv) return doEnv;
  fs.mkdirSync(dadosDir, { recursive: true });
  const arquivo = path.join(dadosDir, "segredo-interno");
  for (let i = 0; i < 5; i++) {
    try {
      const lido = fs.readFileSync(arquivo, "utf8").trim();
      if (lido) return lido;
    } catch {
      /* ainda nao existe */
    }
    const novo = crypto.randomBytes(32).toString("hex");
    const tmp = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(tmp, novo, { mode: 0o600 });
      fs.linkSync(tmp, arquivo);
      return novo;
    } catch {
      /* outro processo criou antes */
    } finally {
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* ja removido */
      }
    }
  }
  throw new Error(`Nao foi possivel criar ${arquivo}`);
}
const SEGREDO = segredoInterno();

// ---------- Atualizacao em andamento (scripts/linux/atualizar.sh) ----------
// O atualizador cria dados/atualizando.flag: o coordenador desliga painel e WhatsApp, espera
// a atualizacao terminar e liga tudo de novo, sem o processo principal sair.
const FLAG_ATUALIZANDO = path.join(dadosDir, "atualizando.flag");
function atualizando() {
  try {
    // Flag esquecida (atualizador morreu) vence em 40 min
    return Date.now() - fs.statSync(FLAG_ATUALIZANDO).mtimeMs < 40 * 60_000;
  } catch {
    return false;
  }
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const supervisionado = process.env.OD_SUPERVISIONADO === "1";
const meuArquivo = path.join(raiz, "scripts", "tudo.mjs");
const minhaVersao = (() => {
  try {
    return fs.statSync(meuArquivo).mtimeMs;
  } catch {
    return 0;
  }
})();

if (atualizando()) {
  log("Atualizacao em andamento; esperando terminar para ligar...");
  while (atualizando()) await esperar(5_000);
}

if (producao && !fs.existsSync(path.join(raiz, ".next", "BUILD_ID"))) {
  log("Modo producao sem build. Rode antes: npm run build (ou use npm run producao).");
  process.exit(1);
}

// ---------- Restos de uma execucao anterior que morreu sem limpar (Linux) ----------
const ARQ_PROCESSOS = path.join(dadosDir, "processos.json");
if (process.platform !== "win32") {
  try {
    const antigos = JSON.parse(fs.readFileSync(ARQ_PROCESSOS, "utf8"));
    for (const pid of Array.isArray(antigos) ? antigos : []) {
      let cmd = "";
      try {
        cmd = fs.readFileSync(`/proc/${pid}/cmdline`, "utf8");
      } catch {
        continue; // ja morreu
      }
      if (!cmd.includes(raiz)) continue;
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        try {
          process.kill(pid, "SIGKILL");
        } catch {
          /* ja morreu */
        }
      }
      log(`Encerrado processo que sobrou da execucao anterior (pid ${pid}).`);
    }
  } catch {
    /* sem registro */
  }
}
function registrarProcessos() {
  if (process.platform === "win32") return;
  const pids = [...servicos.values()].map((r) => r.proc?.pid).filter(Boolean);
  try {
    fs.writeFileSync(ARQ_PROCESSOS, JSON.stringify(pids));
  } catch {
    /* sem registro */
  }
}

// ---------- Servicos vigiados ----------
let encerrando = false;
let pausado = false;
const servicos = new Map();

/** Mata o processo e tudo que ele abriu (no Windows o "kill" comum deixa os filhos vivos). */
function matarArvore(proc) {
  if (!proc?.pid || proc.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    process.kill(-proc.pid, "SIGTERM"); // grupo inteiro (spawn com detached)
  } catch {
    try {
      proc.kill("SIGTERM");
    } catch {
      /* ja morreu */
    }
  }
  const forcar = setTimeout(() => {
    try {
      process.kill(-proc.pid, "SIGKILL");
    } catch {
      /* ja morreu */
    }
  }, 8_000);
  forcar.unref();
}

/** Repassa a saida do filho para a tela e para o log, linha por linha. */
function repassar(fluxo, destino) {
  let resto = "";
  fluxo.setEncoding("utf8");
  fluxo.on("data", (pedaco) => {
    destino.write(pedaco);
    const texto = resto + pedaco;
    const linhas = texto.split(/\r?\n/);
    resto = linhas.pop() ?? "";
    if (linhas.length) gravarLog(linhas.map(semCor).join("\n") + "\n");
  });
  fluxo.on("end", () => {
    if (resto) gravarLog(semCor(resto) + "\n");
  });
}

/**
 * Sobe um servico e o mantem de pe.
 * `saude`: funcao que responde true/false; 3 falhas seguidas (depois da carencia) = reinicio.
 */
function subir(nome, args, cwd, saude, carenciaMs) {
  const reg = servicos.get(nome) || { quedas: 0, proc: null, inicio: 0, falhasSaude: 0, timer: null };
  servicos.set(nome, reg);
  reg.inicio = Date.now();
  reg.falhasSaude = 0;
  const proc = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? "1" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
    windowsHide: true,
  });
  reg.proc = proc;
  reg.args = args;
  reg.cwd = cwd;
  registrarProcessos();
  repassar(proc.stdout, process.stdout);
  repassar(proc.stderr, process.stderr);
  proc.on("error", (e) => log(`[${nome}] nao consegui iniciar: ${e.message}`));
  proc.on("exit", (code, sinal) => {
    if (reg.proc !== proc) return;
    reg.proc = null;
    registrarProcessos();
    if (encerrando || pausado) return;
    const seguidas = Date.now() - reg.inicio > 10 * 60_000 ? 1 : reg.quedas + 1;
    reg.quedas = seguidas;
    const espera = Math.min(60_000, 5_000 * 2 ** (seguidas - 1));
    log(`[${nome}] parou (codigo ${code ?? sinal ?? 0}); subindo de novo em ${espera / 1000}s (queda ${seguidas}).`);
    reg.timer = setTimeout(() => {
      reg.timer = null;
      if (!encerrando && !pausado) subir(nome, args, cwd, saude, carenciaMs);
    }, espera);
  });
  reg.saude = saude;
  reg.carenciaMs = carenciaMs;
}

async function checarSaude() {
  if (pausado) return;
  for (const [nome, reg] of servicos) {
    if (!reg.proc || !reg.saude || Date.now() - reg.inicio < reg.carenciaMs) continue;
    const ok = await reg.saude().catch(() => false);
    if (ok) {
      reg.falhasSaude = 0;
      continue;
    }
    reg.falhasSaude++;
    if (reg.falhasSaude >= 3) {
      log(`[${nome}] ligado mas sem responder ha ${reg.falhasSaude} checagens; reiniciando.`);
      reg.falhasSaude = 0;
      matarArvore(reg.proc);
    }
  }
}

async function responde(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  await r.body?.cancel().catch(() => {});
  return r.status < 500;
}

// ---------- Painel ----------
const nextBin = path.join(raiz, "node_modules", "next", "dist", "bin", "next");
log(
  `Subindo OD Oferta ${producao ? "(PRODUCAO)" : "(desenvolvimento)"} em ${PAINEL_HOST}:${PAINEL_PORTA}: painel + WhatsApp + coletor 20s + piloto automatico. Log: ${logArquivo}`
);
subir(
  "web",
  [nextBin, producao ? "start" : "dev", "-H", PAINEL_HOST, "-p", String(PAINEL_PORTA)],
  raiz,
  () => responde(`${appUrl}/api/auth`),
  producao ? 90_000 : 240_000
);

// ---------- WhatsApp ----------
const tsxCli = path.join(waDir, "node_modules", "tsx", "dist", "cli.mjs");
if (fs.existsSync(tsxCli)) {
  subir(
    "whatsapp",
    [tsxCli, "src/index.ts"],
    waDir,
    () => responde(`http://127.0.0.1:${WA_PORTA}/status`, { "x-whatsapp-token": process.env.WHATSAPP_TOKEN?.trim() || SEGREDO }),
    60_000
  );
} else {
  log("servicos/whatsapp nao instalado. Rode: cd servicos/whatsapp && npm install");
}

// ---------- Windows: nao deixa o computador dormir enquanto o sistema roda ----------
// Dormir derruba o WhatsApp e para os disparos. A tela pode apagar normalmente.
// (PEGA_DEIXAR_DORMIR=1 no .env desliga isso.)
let acordado = null;
if (process.platform === "win32" && process.env.PEGA_DEIXAR_DORMIR !== "1") {
  const ps =
    "$t=Add-Type -Name E -Namespace W -PassThru -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);';" +
    "while($true){[void]$t::SetThreadExecutionState([uint32]'0x80000001');Start-Sleep -Seconds 60}";
  try {
    acordado = spawn("powershell", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps], {
      stdio: "ignore",
      windowsHide: true,
    });
    acordado.on("error", () => {});
    log("O computador nao vai dormir enquanto o OD Oferta estiver ligado (a tela pode apagar).");
  } catch {
    /* sem PowerShell: segue */
  }
}

async function vigiarAtualizacao() {
  if (pausado || encerrando || !atualizando()) return;
  pausado = true;
  log("Atualizacao comecou: desligando painel e WhatsApp ate terminar...");
  for (const reg of servicos.values()) {
    if (reg.timer) clearTimeout(reg.timer);
    reg.timer = null;
    matarArvore(reg.proc);
  }
  while (atualizando() && !encerrando) await esperar(5_000);
  if (encerrando) return;
  let versaoNova = 0;
  try {
    versaoNova = fs.statSync(meuArquivo).mtimeMs;
  } catch {
    /* sem arquivo */
  }
  if (supervisionado && versaoNova !== minhaVersao) {
    // O proprio coordenador mudou: sai e o systemd / rodar.sh liga a versao nova
    log("Atualizacao terminou e o coordenador mudou; reiniciando por inteiro.");
    encerrar();
    return;
  }
  log("Atualizacao terminou; ligando tudo de novo.");
  pausado = false;
  for (const [nome, reg] of servicos) {
    reg.quedas = 0;
    subir(nome, reg.args, reg.cwd, reg.saude, reg.carenciaMs);
  }
}
const timerAtualizacao = setInterval(() => {
  vigiarAtualizacao().catch(() => {});
}, 5_000);

const timerSaude = setInterval(() => {
  checarSaude().catch(() => {});
}, 60_000);

// ---------- Coletor continuo de todas as fontes ativas a cada 20 segundos (sem duplicar) ----------
let coletandoFontes = false;
async function rodarColetorContinuo() {
  if (coletandoFontes) return;
  coletandoFontes = true;
  try {
    const res = await fetch(`${appUrl}/api/fontes/coletar`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-pega-segredo": SEGREDO },
      body: JSON.stringify({ automatico: true }),
      signal: AbortSignal.timeout(5 * 60_000),
    });
    if (!res.ok) return;
    const out = await res.json().catch(() => ({}));
    if (out?.novas > 0) {
      log(`[coletor-20s] +${out.novas} novas ofertas (${out.duplicadas || 0} duplicadas barradas)`);
    }
  } catch {
    /* servidor ainda subindo ou coleta demorou demais */
  } finally {
    coletandoFontes = false;
  }
}

const inicioColetor = setTimeout(() => {
  rodarColetorContinuo();
}, 6_000);

const timerColetor = setInterval(() => {
  rodarColetorContinuo();
}, 20_000);

// O Piloto Automatico roda dentro do proprio servidor (src/instrumentation.ts).

// Um erro bobo no coordenador nao pode derrubar tudo
process.on("uncaughtException", (e) => log(`erro inesperado ignorado: ${e instanceof Error ? e.stack || e.message : e}`));
process.on("unhandledRejection", (e) => log(`erro solto ignorado: ${e instanceof Error ? e.message : e}`));

function encerrar() {
  if (encerrando) return;
  encerrando = true;
  log("Desligando...");
  clearTimeout(inicioColetor);
  clearInterval(timerColetor);
  clearInterval(timerSaude);
  clearInterval(timerAtualizacao);
  for (const reg of servicos.values()) {
    if (reg.timer) clearTimeout(reg.timer);
    matarArvore(reg.proc);
  }
  matarArvore(acordado);
  setTimeout(() => process.exit(0), process.platform === "win32" ? 500 : 2_000);
}

process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);
process.on("SIGHUP", encerrar);
