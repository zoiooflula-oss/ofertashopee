import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { getDb } from "./db";

/**
 * Identidade do sistema (nome, mascote e cores), escolhida por quem instala.
 * Fica no banco (dados/pega-oferta.db) e o mascote em dados/identidade/. A pasta dados/ fica
 * fora do Git, entao atualizar o sistema nunca troca o que a pessoa escolheu.
 */

export interface Identidade {
  nome: string;
  /** Cor principal (botoes, menu, destaque do topo). */
  cor: string;
  /** Cor de detalhe (selos, avisos, numeros). */
  corDestaque: string;
  /** Endereco do mascote ("" = mascote padrao, a coruja). */
  mascote: string;
  /** true se a pessoa trocou alguma coisa. */
  personalizada: boolean;
}

export const IDENTIDADE_PADRAO = {
  nome: "OD Oferta",
  cor: "#22366a",
  corDestaque: "#d9722b",
};

const CHAVES = {
  nome: "identidade_nome",
  cor: "identidade_cor",
  corDestaque: "identidade_cor_destaque",
  mascote: "identidade_mascote",
} as const;

const TIPOS_MASCOTE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export function pastaIdentidade(): string {
  const dados = process.env.PEGA_DADOS_DIR?.trim() || path.join(process.cwd(), "dados");
  return path.join(dados, "identidade");
}

function ler(chave: string): string {
  try {
    const r = getDb().prepare("SELECT valor FROM configuracoes WHERE chave = ?").get(chave) as { valor: string } | undefined;
    return r?.valor ?? "";
  } catch {
    return "";
  }
}

function gravar(chave: string, valor: string) {
  getDb()
    .prepare("INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor")
    .run(chave, valor);
}

export function corValida(v: unknown): string {
  const s = String(v ?? "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(s) ? s : "";
}

/** Arquivo do mascote salvo (ex.: "mascote-1734000000.webp"), se ainda existir. */
export function arquivoMascote(): { caminho: string; tipo: string } | null {
  const nome = ler(CHAVES.mascote);
  if (!nome || nome.includes("/") || nome.includes("\\")) return null;
  const caminho = path.join(pastaIdentidade(), nome);
  const ext = nome.split(".").pop() || "";
  if (!TIPOS_MASCOTE[ext] || !fs.existsSync(caminho)) return null;
  return { caminho, tipo: TIPOS_MASCOTE[ext] };
}

export function lerIdentidade(): Identidade {
  const nome = ler(CHAVES.nome).trim();
  const cor = corValida(ler(CHAVES.cor));
  const corDestaque = corValida(ler(CHAVES.corDestaque));
  const arq = arquivoMascote();
  return {
    nome: nome || IDENTIDADE_PADRAO.nome,
    cor: cor || IDENTIDADE_PADRAO.cor,
    corDestaque: corDestaque || IDENTIDADE_PADRAO.corDestaque,
    // O nome do arquivo muda a cada troca, entao o navegador nunca mostra o mascote velho
    mascote: arq ? `/identidade/mascote?v=${encodeURIComponent(path.basename(arq.caminho))}` : "",
    personalizada: Boolean(nome || cor || corDestaque || arq),
  };
}

export async function salvarIdentidade(dados: {
  nome?: string;
  cor?: string;
  corDestaque?: string;
  /** data URL ou base64 da imagem nova. */
  mascoteBase64?: string;
  removerMascote?: boolean;
  /** Volta tudo para o padrao (coruja, nome e cores originais). */
  restaurar?: boolean;
}): Promise<Identidade> {
  if (dados.restaurar) {
    for (const c of Object.values(CHAVES)) gravar(c, "");
    return lerIdentidade();
  }
  if (typeof dados.nome === "string") {
    const nome = dados.nome.replace(/\s+/g, " ").trim().slice(0, 40);
    gravar(CHAVES.nome, nome === IDENTIDADE_PADRAO.nome ? "" : nome);
  }
  if (typeof dados.cor === "string") {
    const c = corValida(dados.cor);
    if (!c) throw new Error("Cor principal inválida.");
    gravar(CHAVES.cor, c === IDENTIDADE_PADRAO.cor ? "" : c);
  }
  if (typeof dados.corDestaque === "string") {
    const c = corValida(dados.corDestaque);
    if (!c) throw new Error("Cor de destaque inválida.");
    gravar(CHAVES.corDestaque, c === IDENTIDADE_PADRAO.corDestaque ? "" : c);
  }
  if (dados.removerMascote) {
    apagarMascotes();
    gravar(CHAVES.mascote, "");
  } else if (dados.mascoteBase64) {
    const bruto = dados.mascoteBase64.replace(/^data:[^;,]+;base64,/, "");
    const bytes = Buffer.from(bruto, "base64");
    if (bytes.length > 8 * 1024 * 1024) throw new Error("A imagem do mascote passa de 8 MB.");
    const nome = await gravarMascote(bytes);
    gravar(CHAVES.mascote, nome);
  }
  return lerIdentidade();
}

function apagarMascotes(exceto = "") {
  try {
    for (const f of fs.readdirSync(pastaIdentidade())) {
      if (f.startsWith("mascote-") && f !== exceto) fs.rmSync(path.join(pastaIdentidade(), f), { force: true });
    }
  } catch {
    /* pasta ainda nao existe */
  }
}

/**
 * Confere que e imagem de verdade. GIF e WebP animados ficam como estao (o mascote pode
 * mexer, como a coruja). Imagem parada vira PNG quadrado de ate 512px.
 */
async function gravarMascote(bytes: Buffer): Promise<string> {
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(bytes, { animated: true, limitInputPixels: 60_000_000 }).metadata();
  } catch {
    throw new Error("Esse arquivo não é uma imagem (use PNG, JPG, WebP ou GIF).");
  }
  if (!meta.width || !meta.height) throw new Error("Não consegui ler a imagem.");
  const animado = (meta.pages || 1) > 1 && (meta.format === "gif" || meta.format === "webp");
  fs.mkdirSync(pastaIdentidade(), { recursive: true });
  const carimbo = Date.now();
  let nome: string;
  if (animado) {
    nome = `mascote-${carimbo}.${meta.format}`;
    fs.writeFileSync(path.join(pastaIdentidade(), nome), bytes);
  } else {
    nome = `mascote-${carimbo}.png`;
    const png = await sharp(bytes, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(512, 512, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .png()
      .toBuffer();
    fs.writeFileSync(path.join(pastaIdentidade(), nome), png);
  }
  apagarMascotes(nome);
  return nome;
}

// ---------- Cores ----------

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function paraHex([r, g, b]: number[]): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}
/** Mistura a cor com outra (p = quanto da outra entra, 0 a 1). */
function misturar(hex: string, com: string, p: number): string {
  const a = rgb(hex);
  const b = rgb(com);
  return paraHex(a.map((v, i) => v + (b[i] - v) * p));
}
function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Texto que se le em cima da cor (branco ou quase preto). */
function textoSobre(hex: string): string {
  return luminancia(hex) > 0.45 ? "#141a2e" : "#ffffff";
}

/**
 * CSS que troca as cores do painel e das telas de entrada pelas escolhidas.
 * Vazio quando a pessoa nao mexeu nas cores (fica o tema original).
 */
export function cssDaIdentidade(id: Identidade): string {
  const mudouCor = id.cor !== IDENTIDADE_PADRAO.cor;
  const mudouDestaque = id.corDestaque !== IDENTIDADE_PADRAO.corDestaque;
  if (!mudouCor && !mudouDestaque) return "";
  const claro: string[] = [];
  const escuro: string[] = [];
  if (mudouCor) {
    const forte = misturar(id.cor, "#000000", 0.25);
    claro.push(
      `--acao:${id.cor}`,
      `--acao-forte:${forte}`,
      `--acao-suave:${misturar(id.cor, "#ffffff", 0.86)}`,
      `--acao-texto:${textoSobre(id.cor)}`,
      `--marca:${id.cor}`,
      `--marca-forte:${forte}`,
      `--sec-inicio-bg:${misturar(id.cor, "#ffffff", 0.86)}`,
      `--sec-inicio-fg:${id.cor}`,
      `--ac-acao:${id.cor}`,
      `--ac-acao-texto:${textoSobre(id.cor)}`
    );
    escuro.push(`--acao-suave:${misturar(id.cor, "#0d1222", 0.7)}`, `--marca:${id.cor}`, `--marca-forte:${forte}`);
  }
  if (mudouDestaque) {
    const d = id.corDestaque;
    claro.push(
      `--fogo:${d}`,
      `--fogo-2:${misturar(d, "#ffffff", 0.15)}`,
      `--fogo-forte:${misturar(d, "#000000", 0.2)}`,
      `--fogo-suave:${misturar(d, "#ffffff", 0.88)}`,
      `--ac-destaque:${d}`
    );
    const claroDestaque = misturar(d, "#ffffff", 0.15);
    const [r, g, b] = rgb(claroDestaque);
    escuro.push(
      `--fogo:${claroDestaque}`,
      `--fogo-2:${misturar(d, "#ffffff", 0.3)}`,
      `--fogo-forte:${d}`,
      `--fogo-suave:rgba(${r}, ${g}, ${b}, 0.14)`
    );
  }
  const blocoEscuro = escuro.join(";");
  return [
    `:root{${claro.join(";")}}`,
    `@media (prefers-color-scheme: dark){:root:not([data-tema="claro"]){${blocoEscuro}}}`,
    `:root[data-tema="escuro"]{${blocoEscuro}}`,
  ].join("\n");
}
