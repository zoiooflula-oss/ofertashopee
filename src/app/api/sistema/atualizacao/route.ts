import { NextResponse } from "next/server";
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

export const dynamic = "force-dynamic";

/**
 * Botao "Atualizar sistema" (Windows ou Linux, com a pasta clonada do Git):
 * GET  -> versao atual, andamento da ultima atualizacao e (com ?verificar=1) o que tem de novo no GitHub
 * POST -> Windows: abre o scripts\windows\atualizar.ps1 -Automatico numa janela propria.
 *         Linux: roda o scripts/linux/atualizar.sh --automatico em segundo plano.
 *         Os dois param o sistema, baixam, reinstalam, refazem o painel e ligam tudo de novo.
 */

const exec = promisify(execFile);
const RAIZ = process.cwd();
const NO_WINDOWS = process.platform === "win32";
const SCRIPT = NO_WINDOWS
  ? path.join(RAIZ, "scripts", "windows", "atualizar.ps1")
  : path.join(RAIZ, "scripts", "linux", "atualizar.sh");
const STATUS = path.join(process.env.PEGA_DADOS_DIR?.trim() || path.join(RAIZ, "dados"), "atualizacao.json");
/** Uma atualizacao "rodando" ha mais que isso travou (fechou a janela, desligou o PC...). */
const TRAVADA_MS = 30 * 60_000;

interface StatusAtualizacao {
  estado: "rodando" | "concluido" | "erro";
  etapa: string;
  mensagem: string;
  inicio: string;
  atualizado_em: string;
  commit?: string;
}

function suportado(): { ok: boolean; motivo?: string } {
  if (!NO_WINDOWS && process.platform !== "linux") {
    return { ok: false, motivo: "O botão de atualizar funciona no Windows e no Linux." };
  }
  if (!fs.existsSync(path.join(RAIZ, ".git"))) {
    return { ok: false, motivo: "Esta pasta não foi baixada pelo Git, então não dá para atualizar por aqui." };
  }
  if (!fs.existsSync(SCRIPT)) return { ok: false, motivo: `Falta o arquivo ${path.relative(RAIZ, SCRIPT)}.` };
  return { ok: true };
}

function lerStatus(): StatusAtualizacao | null {
  try {
    const bruto = fs.readFileSync(STATUS, "utf8").replace(/^﻿/, "");
    return JSON.parse(bruto) as StatusAtualizacao;
  } catch {
    return null;
  }
}

function emAndamento(s: StatusAtualizacao | null): boolean {
  if (!s || s.estado !== "rodando") return false;
  const quando = Date.parse(s.atualizado_em || s.inicio || "");
  return Number.isFinite(quando) && Date.now() - quando < TRAVADA_MS;
}

async function git(args: string[], timeout = 15_000): Promise<string> {
  const { stdout } = await exec("git", args, { cwd: RAIZ, timeout, windowsHide: true });
  return stdout.trim();
}

async function novidades(ref: string): Promise<string[]> {
  try {
    const log = await git(["log", "--no-merges", "--format=%s", `HEAD..${ref}`]);
    return log ? log.split(/\r?\n/).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export async function GET(req: Request) {
  const sup = suportado();
  const status = lerStatus();
  let versao: { commit: string; data: string; titulo: string } | null = null;
  try {
    const [commit, data, titulo] = (await git(["log", "-1", "--format=%h%n%cI%n%s"])).split(/\r?\n/);
    versao = { commit, data, titulo };
  } catch {
    /* sem git */
  }

  const resposta: Record<string, unknown> = {
    suportado: sup.ok,
    motivo: sup.motivo || "",
    versao,
    status,
    rodando: emAndamento(status),
  };

  if (sup.ok && new URL(req.url).searchParams.get("verificar") === "1") {
    const erros: string[] = [];
    try {
      await git(["fetch", "--quiet", "origin"], 45_000);
    } catch {
      erros.push("Não consegui falar com o seu GitHub (internet ou login).");
    }
    // OD Oferta e uma distribuicao propria: as atualizacoes vem so do seu GitHub
    const doSeuGithub = await novidades("origin/main");
    resposta.verificacao = {
      em: new Date().toISOString(),
      do_seu_github: doSeuGithub,
      total: doSeuGithub.length,
      erros,
    };
  }

  return NextResponse.json(resposta);
}

export async function POST() {
  const sup = suportado();
  if (!sup.ok) return NextResponse.json({ ok: false, erro: sup.motivo }, { status: 400 });
  if (emAndamento(lerStatus())) {
    return NextResponse.json({ ok: false, erro: "Já tem uma atualização em andamento." }, { status: 409 });
  }

  // Marca na hora, para a tela ja mostrar o andamento (o script sobrescreve logo em seguida)
  const agora = new Date().toISOString();
  try {
    fs.mkdirSync(path.dirname(STATUS), { recursive: true });
    fs.writeFileSync(
      STATUS,
      JSON.stringify({ estado: "rodando", etapa: "Abrindo o atualizador", mensagem: "", inicio: agora, atualizado_em: agora })
    );
  } catch {
    /* segue: o script grava o andamento */
  }

  // Ambiente limpo: as variaveis do servidor em producao (NODE_ENV, __NEXT_PRIVATE_*...) quebram o
  // "npm install" e o "next build" que o atualizador roda.
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (k === "NODE_ENV" || k === "PORT" || k === "NEXT_RUNTIME" || k.startsWith("__NEXT") || k.startsWith("NEXT_PRIVATE")) continue;
    if (k.startsWith("npm_") || k === "INIT_CWD" || k === "NODE") continue;
    env[k] = v;
  }
  try {
    if (NO_WINDOWS) {
      // Janela propria ("start"): continua viva quando o atualizador desligar este servidor
      const linha = `/d /c start "OD Oferta - atualizando" powershell -NoProfile -ExecutionPolicy Bypass -File "${SCRIPT}" -Automatico`;
      const filho = spawn("cmd.exe", [linha], {
        cwd: RAIZ,
        env: env as NodeJS.ProcessEnv,
        detached: true,
        stdio: "ignore",
        windowsVerbatimArguments: true,
      });
      filho.unref();
    } else {
      // Grupo de processos proprio (detached): sobrevive quando o coordenador desligar este servidor
      const filho = spawn("bash", [SCRIPT, "--automatico"], {
        cwd: RAIZ,
        env: env as NodeJS.ProcessEnv,
        detached: true,
        stdio: "ignore",
      });
      filho.unref();
    }
  } catch (e) {
    return NextResponse.json(
      { ok: false, erro: e instanceof Error ? e.message : "Não consegui abrir o atualizador." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true, inicio: agora });
}
