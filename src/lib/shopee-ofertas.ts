import crypto from "node:crypto";
import { getDb, gerarId, type Marca } from "./db";
import { desencurtarUrl, detectarLoja, extrairHashDedup, linkCurtoShopee } from "./afiliado";
import { jaExisteRecente } from "./coletor";
import { registrarPrecoHistorico } from "./db-v3";
import { NICHOS, NICHOS_POR_ID, classificarNichos } from "./nichos";
import { credenciaisShopee, gerarLinkCurtoShopee } from "./shopee-api";

/**
 * Ofertas da Shopee direto da Affiliate Open API (busca, listas, coleta automatica,
 * teste de link e relatorio de comissoes). Usa as mesmas credenciais (AppID + Secret)
 * de Contas de Afiliado / Conexoes. Os links que vem da API (offerLink) ja sao da
 * conta do usuario: s.shopee.com.br gerado com o AppID dele.
 */

const ENDPOINT = "https://open-api.affiliate.shopee.com.br/graphql";

// ---------- Cliente GraphQL ----------

export class ErroShopee extends Error {}

async function consultar<T>(query: string, tentativas = 3): Promise<T> {
  const cred = credenciaisShopee();
  if (!cred) throw new ErroShopee("Configure o AppID e a Secret da API da Shopee em Contas de Afiliado.");
  let ultimoErro = "Falha ao falar com a Shopee.";
  for (let i = 0; i < tentativas; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 600 * i));
    const payload = JSON.stringify({ query });
    const ts = Math.floor(Date.now() / 1000);
    const assinatura = crypto
      .createHash("sha256")
      .update(`${cred.appId}${ts}${payload}${cred.secret}`)
      .digest("hex");
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12_000);
      const res = await fetch(ENDPOINT, {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `SHA256 Credential=${cred.appId}, Timestamp=${ts}, Signature=${assinatura}`,
        },
        body: payload,
      });
      clearTimeout(t);
      const d = (await res.json().catch(() => ({}))) as {
        data?: T;
        errors?: Array<{ message?: string; extensions?: { code?: number } }>;
      };
      if (d.errors?.length) {
        const e = d.errors[0];
        ultimoErro = e.message || `Shopee respondeu ${res.status}.`;
        // 10000 = "System Error" (instavel do lado da Shopee): tenta de novo. Outros codigos: nao adianta.
        if (e.extensions?.code !== 10000) break;
        continue;
      }
      if (d.data) return d.data;
      ultimoErro = `Shopee respondeu ${res.status}.`;
    } catch (e) {
      ultimoErro = e instanceof Error ? e.message : ultimoErro;
    }
  }
  throw new ErroShopee(ultimoErro);
}

// ---------- Produtos ----------

export interface ProdutoShopee {
  itemId: string;
  nome: string;
  preco: number;
  precoMin: number;
  precoMax: number;
  precoAntigo: number | null;
  desconto: number;
  vendas: number;
  nota: number;
  comissaoPct: number;
  comissaoValor: number;
  loja: string;
  lojaId: string;
  /** 1 = Shopee Mall (oficial), 2/4 = loja indicada. Vazio = loja comum. */
  lojaTipo: number[];
  imagem: string;
  linkProduto: string;
  linkAfiliado: string;
  fimOferta: number | null;
}

interface NoProduto {
  itemId: number | string;
  productName: string;
  price: string;
  priceMin: string;
  priceMax: string;
  priceDiscountRate: number | null;
  sales: number | null;
  ratingStar: string | null;
  commissionRate: string | null;
  commission: string | null;
  shopName: string;
  shopId: number | string;
  shopType: number[] | null;
  imageUrl: string;
  productLink: string;
  offerLink: string;
  periodEndTime: number | null;
}

const CAMPOS_PRODUTO =
  "itemId productName price priceMin priceMax priceDiscountRate sales ratingStar commissionRate commission shopName shopId shopType imageUrl productLink offerLink periodEndTime";

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function normalizar(n: NoProduto): ProdutoShopee {
  const preco = num(n.price) || num(n.priceMin);
  const desconto = Math.max(0, Math.round(num(n.priceDiscountRate)));
  const precoAntigo =
    desconto > 0 && desconto < 100 && preco > 0 ? Math.round((preco / (1 - desconto / 100)) * 100) / 100 : null;
  const fim = num(n.periodEndTime);
  return {
    itemId: String(n.itemId),
    nome: (n.productName || "").trim(),
    preco,
    precoMin: num(n.priceMin) || preco,
    precoMax: num(n.priceMax) || preco,
    precoAntigo,
    desconto,
    vendas: num(n.sales),
    nota: num(n.ratingStar),
    comissaoPct: Math.round(num(n.commissionRate) * 1000) / 10,
    comissaoValor: Math.round(num(n.commission) * 100) / 100,
    loja: n.shopName || "",
    lojaId: String(n.shopId || ""),
    lojaTipo: Array.isArray(n.shopType) ? n.shopType : [],
    imagem: n.imageUrl || "",
    linkProduto: n.productLink || "",
    linkAfiliado: n.offerLink || "",
    // 32503651199 = "sem fim" (ano 3000)
    fimOferta: fim > 0 && fim < 32503651199 ? fim : null,
  };
}

export type OrdemBusca = "relevancia" | "vendas" | "maior_preco" | "menor_preco" | "comissao";
export type ListaPronta = "mais_vendidos" | "maior_comissao";

const SORT: Record<OrdemBusca, number> = {
  relevancia: 1,
  vendas: 2,
  maior_preco: 3,
  menor_preco: 4,
  comissao: 5,
};

export interface ResultadoBusca {
  produtos: ProdutoShopee[];
  temMais: boolean;
  pagina: number;
  /** Quando a ordem pedida falhou na Shopee e a busca caiu para "relevancia". */
  aviso?: string;
}

export async function buscarProdutos(opcoes: {
  palavra?: string;
  ordem?: OrdemBusca;
  lista?: ListaPronta;
  pagina?: number;
  limite?: number;
}): Promise<ResultadoBusca> {
  const pagina = Math.max(1, Math.floor(opcoes.pagina || 1));
  const limite = Math.min(50, Math.max(1, Math.floor(opcoes.limite || 20)));
  const palavra = (opcoes.palavra || "").trim().slice(0, 120);
  if (opcoes.lista === "maior_comissao" && !palavra) {
    throw new ErroShopee("Para ver as maiores comissões, digite também o nome de um produto.");
  }

  const montar = (ordem?: OrdemBusca) => {
    const args: string[] = [`page:${pagina}`, `limit:${limite}`];
    if (palavra) args.push(`keyword:${JSON.stringify(palavra)}`);
    if (opcoes.lista === "mais_vendidos") args.push("listType:2");
    if (opcoes.lista === "maior_comissao") args.push("listType:1");
    if (ordem && ordem !== "relevancia") args.push(`sortType:${SORT[ordem]}`);
    return `{productOfferV2(${args.join(",")}){nodes{${CAMPOS_PRODUTO}} pageInfo{page hasNextPage}}}`;
  };

  type Resp = { productOfferV2: { nodes: NoProduto[]; pageInfo: { hasNextPage: boolean } } };
  let aviso: string | undefined;
  let d: Resp;
  try {
    d = await consultar<Resp>(montar(opcoes.ordem));
  } catch (e) {
    // Algumas ordenacoes falham de vez em quando do lado da Shopee: cai para relevancia e ordena aqui
    if (!opcoes.ordem || opcoes.ordem === "relevancia") throw e;
    d = await consultar<Resp>(montar("relevancia"));
    aviso = "A Shopee não aceitou essa ordenação agora. Mostrando por relevância, reordenado aqui.";
  }
  let produtos = (d.productOfferV2?.nodes || []).map(normalizar).filter((p) => p.nome && p.linkAfiliado);
  if (aviso) produtos = ordenarLocal(produtos, opcoes.ordem!);
  return { produtos, temMais: Boolean(d.productOfferV2?.pageInfo?.hasNextPage), pagina, aviso };
}

function ordenarLocal(lista: ProdutoShopee[], ordem: OrdemBusca): ProdutoShopee[] {
  const c = [...lista];
  if (ordem === "vendas") c.sort((a, b) => b.vendas - a.vendas);
  if (ordem === "maior_preco") c.sort((a, b) => b.preco - a.preco);
  if (ordem === "menor_preco") c.sort((a, b) => a.preco - b.preco);
  if (ordem === "comissao") c.sort((a, b) => b.comissaoValor - a.comissaoValor);
  return c;
}

export async function produtoPorId(itemId: string): Promise<ProdutoShopee | null> {
  if (!/^\d{3,20}$/.test(itemId)) return null;
  const d = await consultar<{ productOfferV2: { nodes: NoProduto[] } }>(
    `{productOfferV2(itemId:${itemId},limit:1){nodes{${CAMPOS_PRODUTO}}}}`
  );
  const n = d.productOfferV2?.nodes?.[0];
  return n ? normalizar(n) : null;
}

/** Tira o ID do produto de links shopee.com.br/nome-i.LOJA.ITEM ou /product/LOJA/ITEM. */
export function idsDoLinkShopee(url: string): { lojaId: string; itemId: string } | null {
  const m = url.match(/-i\.(\d+)\.(\d+)/) || url.match(/\/product\/(\d+)\/(\d+)/) || url.match(/\/(\d{5,})\/(\d{6,})(?:[/?#]|$)/);
  return m ? { lojaId: m[1], itemId: m[2] } : null;
}

// ---------- Testar / converter link ----------

export interface ResultadoLink {
  ok: boolean;
  erro?: string;
  linkAfiliado?: string;
  urlProduto?: string;
  produto?: ProdutoShopee | null;
  eraLinkCurto?: boolean;
}

export async function converterLinkShopee(url: string): Promise<ResultadoLink> {
  const entrada = url.trim();
  if (!/^https?:\/\//i.test(entrada)) return { ok: false, erro: "Cole um link completo, começando com https://" };
  if (detectarLoja(entrada) !== "shopee") return { ok: false, erro: "Esse link não é da Shopee." };
  if (!credenciaisShopee()) return { ok: false, erro: "Configure o AppID e a Secret da API da Shopee em Contas de Afiliado." };

  const eraLinkCurto = linkCurtoShopee(entrada);
  // Link curto (de outra pessoa ou seu): abre ate o produto para gerar o SEU link
  const expandido = eraLinkCurto ? await desencurtarUrl(entrada) : entrada;
  const ids = idsDoLinkShopee(expandido);
  const urlProduto = ids ? `https://shopee.com.br/product/${ids.lojaId}/${ids.itemId}` : limparUrl(expandido);
  if (linkCurtoShopee(urlProduto)) {
    return { ok: false, erro: "Não consegui abrir esse link curto até o produto. Cole o link da página do produto." };
  }

  const r = await gerarLinkCurtoShopee(urlProduto);
  if (!r.ok) return { ok: false, erro: r.erro };
  let produto: ProdutoShopee | null = null;
  if (ids) produto = await produtoPorId(ids.itemId).catch(() => null);
  return { ok: true, linkAfiliado: r.link, urlProduto, produto, eraLinkCurto };
}

function limparUrl(u: string): string {
  try {
    const x = new URL(u);
    return `${x.origin}${x.pathname}`;
  } catch {
    return u;
  }
}

// ---------- Mandar para a fila ----------

function marcaPrincipal(): Marca | undefined {
  return getDb().prepare("SELECT * FROM marcas ORDER BY criado_em ASC LIMIT 1").get() as Marca | undefined;
}

function bloqueadaPelaMarca(titulo: string, preco: number, marca: Marca): string | null {
  const lower = titulo.toLowerCase();
  const bloq = (marca.palavras_bloqueadas || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .find((b) => lower.includes(b));
  if (bloq) return `Tem a palavra bloqueada "${bloq}"`;
  if (preco > 0 && marca.preco_min > 0 && preco < marca.preco_min) return "Abaixo do preço mínimo da conta";
  if (preco > 0 && marca.preco_max > 0 && preco > marca.preco_max) return "Acima do preço máximo da conta";
  return null;
}

function formatarBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function resumoProduto(p: ProdutoShopee): string {
  const partes = [
    `Comissão ${p.comissaoPct.toLocaleString("pt-BR")}% (${formatarBRL(p.comissaoValor)} por venda)`,
    p.vendas ? `${p.vendas.toLocaleString("pt-BR")} vendidos` : "",
    p.nota ? `nota ${p.nota.toLocaleString("pt-BR")}` : "",
    p.loja ? `loja ${p.loja}` : "",
  ];
  return partes.filter(Boolean).join(" · ");
}

export type ResultadoInsercao =
  | { ok: true; id: string }
  | { ok: false; motivo: string; duplicada?: boolean };

export function inserirOfertaShopee(
  p: ProdutoShopee,
  opcoes: { origem: string; nichoExtra?: string; respeitarFiltrosDaConta?: boolean }
): ResultadoInsercao {
  const marca = marcaPrincipal();
  if (!marca) return { ok: false, motivo: "Nenhuma conta de afiliado cadastrada." };
  if (!p.linkAfiliado || !p.linkProduto) return { ok: false, motivo: "Produto sem link." };
  if (opcoes.respeitarFiltrosDaConta) {
    const bloq = bloqueadaPelaMarca(p.nome, p.preco, marca);
    if (bloq) return { ok: false, motivo: bloq };
  }
  const hash = extrairHashDedup(p.linkProduto, p.nome);
  if (jaExisteRecente(hash, p.nome, p.linkProduto)) {
    return { ok: false, motivo: "Essa oferta já está no sistema.", duplicada: true };
  }
  const nichos = new Set(classificarNichos(p.nome));
  if (opcoes.nichoExtra && NICHOS_POR_ID.has(opcoes.nichoExtra)) nichos.add(opcoes.nichoExtra);

  const id = gerarId("ofr");
  getDb()
    .prepare(
      `INSERT INTO ofertas (
        id, marca_id, fonte_id, titulo, loja, preco, preco_antigo, desconto_pct,
        cupom, url_original, url_afiliado, imagem_url, hash_dedup, status,
        cliques, exemplo, origem_label, texto_original, criado_em, enviada_em, nichos
      ) VALUES (?, ?, NULL, ?, 'shopee', ?, ?, ?, '', ?, ?, ?, ?, 'nova', 0, 0, ?, ?, ?, NULL, ?)`
    )
    .run(
      id,
      marca.id,
      p.nome.slice(0, 140),
      p.preco,
      p.precoAntigo,
      p.desconto || null,
      p.linkProduto,
      p.linkAfiliado,
      p.imagem,
      hash,
      opcoes.origem,
      resumoProduto(p),
      new Date().toISOString(),
      Array.from(nichos).join(",")
    );
  if (p.preco > 0) registrarPrecoHistorico(hash, p.preco);
  return { ok: true, id };
}

// ---------- Coleta automatica ----------

export interface ConfigColetaShopee {
  ativo: boolean;
  intervalo_min: number;
  por_rodada: number;
  mais_vendidos: boolean;
  maior_comissao: boolean;
  palavras: string[];
  nichos: string[];
  desconto_min: number;
  comissao_min: number;
  nota_min: number;
  vendas_min: number;
  preco_min: number;
  preco_max: number;
  so_lojas_destaque: boolean;
}

export const CONFIG_PADRAO: ConfigColetaShopee = {
  ativo: false,
  intervalo_min: 30,
  por_rodada: 10,
  mais_vendidos: true,
  maior_comissao: false,
  palavras: [],
  nichos: [],
  desconto_min: 20,
  comissao_min: 0,
  nota_min: 4.5,
  vendas_min: 50,
  preco_min: 0,
  preco_max: 0,
  so_lojas_destaque: false,
};

const CHAVE_CFG = "shopee_coleta";
const CHAVE_ESTADO = "shopee_coleta_estado";

function lerChave(chave: string): string {
  const r = getDb().prepare("SELECT valor FROM configuracoes WHERE chave = ?").get(chave) as
    | { valor: string }
    | undefined;
  return r?.valor || "";
}

function gravarChave(chave: string, valor: string) {
  getDb()
    .prepare(
      "INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor"
    )
    .run(chave, valor);
}

function limitar(v: unknown, min: number, max: number, padrao: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}

export function sanitizarConfig(c: Partial<ConfigColetaShopee>): ConfigColetaShopee {
  const base = { ...CONFIG_PADRAO, ...c };
  return {
    ativo: Boolean(base.ativo),
    intervalo_min: Math.round(limitar(base.intervalo_min, 5, 1440, 30)),
    por_rodada: Math.round(limitar(base.por_rodada, 1, 50, 10)),
    mais_vendidos: Boolean(base.mais_vendidos),
    maior_comissao: Boolean(base.maior_comissao),
    palavras: (Array.isArray(base.palavras) ? base.palavras : [])
      .map((s) => String(s).trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 30),
    nichos: (Array.isArray(base.nichos) ? base.nichos : []).filter((n) => NICHOS_POR_ID.has(n)),
    desconto_min: limitar(base.desconto_min, 0, 95, 0),
    comissao_min: limitar(base.comissao_min, 0, 100, 0),
    nota_min: limitar(base.nota_min, 0, 5, 0),
    vendas_min: Math.round(limitar(base.vendas_min, 0, 1_000_000, 0)),
    preco_min: limitar(base.preco_min, 0, 1_000_000, 0),
    preco_max: limitar(base.preco_max, 0, 1_000_000, 0),
    so_lojas_destaque: Boolean(base.so_lojas_destaque),
  };
}

export function lerConfigColeta(): ConfigColetaShopee {
  try {
    return sanitizarConfig(JSON.parse(lerChave(CHAVE_CFG) || "{}"));
  } catch {
    return { ...CONFIG_PADRAO };
  }
}

export function salvarConfigColeta(c: Partial<ConfigColetaShopee>): ConfigColetaShopee {
  const limpa = sanitizarConfig({ ...lerConfigColeta(), ...c });
  gravarChave(CHAVE_CFG, JSON.stringify(limpa));
  return limpa;
}

export interface EstadoColeta {
  ultima: string | null;
  ultima_novas: number;
  ultimo_erro: string | null;
  total: number;
  paginas: Record<string, number>;
}

export function lerEstadoColeta(): EstadoColeta {
  try {
    const e = JSON.parse(lerChave(CHAVE_ESTADO) || "{}") as Partial<EstadoColeta>;
    return {
      ultima: e.ultima || null,
      ultima_novas: e.ultima_novas || 0,
      ultimo_erro: e.ultimo_erro || null,
      total: e.total || 0,
      paginas: e.paginas || {},
    };
  } catch {
    return { ultima: null, ultima_novas: 0, ultimo_erro: null, total: 0, paginas: {} };
  }
}

/** Motivo para a oferta nao entrar pela coleta automatica, ou null se passa. */
export function motivoFiltro(p: ProdutoShopee, c: ConfigColetaShopee): string | null {
  if (c.desconto_min > 0 && p.desconto < c.desconto_min) return "desconto";
  if (c.comissao_min > 0 && p.comissaoPct < c.comissao_min) return "comissao";
  if (c.nota_min > 0 && p.nota > 0 && p.nota < c.nota_min) return "nota";
  if (c.vendas_min > 0 && p.vendas < c.vendas_min) return "vendas";
  if (c.preco_min > 0 && p.preco < c.preco_min) return "preco";
  if (c.preco_max > 0 && p.preco > c.preco_max) return "preco";
  if (c.so_lojas_destaque && p.lojaTipo.length === 0) return "loja";
  return null;
}

interface Consulta {
  chave: string;
  rotulo: string;
  lista?: ListaPronta;
  palavra?: string;
  nicho?: string;
}

function sortear<T>(lista: T[], n: number): T[] {
  const c = [...lista];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c.slice(0, n);
}

function consultasDaRodada(c: ConfigColetaShopee): Consulta[] {
  const lista: Consulta[] = [];
  if (c.mais_vendidos) lista.push({ chave: "lista:vendidos", rotulo: "Mais vendidos", lista: "mais_vendidos" });
  // "Maior comissao" na Shopee so funciona junto com um termo: vale para as palavras e os nichos
  const modo: ListaPronta | undefined = c.maior_comissao ? "maior_comissao" : undefined;
  // Palavras: ate 4 por rodada (sorteadas), para nao gastar a cota da API
  for (const p of sortear(c.palavras, 4)) lista.push({ chave: `p:${p.toLowerCase()}`, rotulo: p, palavra: p, lista: modo });
  // Nichos: 1 termo sorteado de cada nicho escolhido (ate 4 nichos por rodada)
  for (const id of sortear(c.nichos, 4)) {
    const nicho = NICHOS.find((n) => n.id === id);
    if (!nicho) continue;
    const termos = nicho.palavras.filter((t) => !t.endsWith("!") && t.length >= 4);
    const termo = sortear(termos, 1)[0];
    if (termo) lista.push({ chave: `n:${id}:${termo}`, rotulo: `${nicho.nome} · ${termo}`, palavra: termo, nicho: id, lista: modo });
  }
  return lista;
}

export interface ResultadoColetaShopee {
  executada: boolean;
  motivo?: string;
  lidas: number;
  novas: number;
  duplicadas: number;
  filtradas: number;
  erro?: string;
}

let rodando = false;

export async function rodarColetaShopee(opcoes: { forcar?: boolean } = {}): Promise<ResultadoColetaShopee> {
  const vazio = { lidas: 0, novas: 0, duplicadas: 0, filtradas: 0 };
  const cfg = lerConfigColeta();
  if (!opcoes.forcar && !cfg.ativo) return { executada: false, motivo: "Coleta da Shopee desligada.", ...vazio };
  if (!credenciaisShopee()) return { executada: false, motivo: "API da Shopee não configurada.", ...vazio };
  const estado = lerEstadoColeta();
  if (!opcoes.forcar && estado.ultima) {
    const passou = Date.now() - new Date(estado.ultima).getTime();
    if (passou < cfg.intervalo_min * 60_000) return { executada: false, motivo: "Ainda não deu o intervalo.", ...vazio };
  }
  if (rodando) return { executada: false, motivo: "Coleta da Shopee já em andamento.", ...vazio };

  const consultas = consultasDaRodada(cfg);
  if (consultas.length === 0) {
    return { executada: false, motivo: "Escolha ao menos uma lista, palavra ou nicho.", ...vazio };
  }

  rodando = true;
  const res: ResultadoColetaShopee = { executada: true, ...vazio };
  const erros: string[] = [];
  try {
    for (const q of consultas) {
      if (res.novas >= cfg.por_rodada) break;
      // Vai andando nas paginas (1 a 5) a cada rodada para trazer produtos diferentes
      const pagina = ((estado.paginas[q.chave] || 0) % 5) + 1;
      estado.paginas[q.chave] = pagina;
      let produtos: ProdutoShopee[] = [];
      try {
        const r = await buscarProdutos({
          palavra: q.palavra,
          lista: q.lista,
          ordem: q.lista ? undefined : "vendas",
          pagina,
          limite: 30,
        });
        produtos = r.produtos;
      } catch (e) {
        erros.push(`${q.rotulo}: ${e instanceof Error ? e.message : "erro"}`);
        continue;
      }
      res.lidas += produtos.length;
      for (const p of produtos) {
        if (res.novas >= cfg.por_rodada) break;
        if (motivoFiltro(p, cfg)) {
          res.filtradas++;
          continue;
        }
        const ins = inserirOfertaShopee(p, {
          origem: `Shopee API · ${q.rotulo}`,
          nichoExtra: q.nicho,
          respeitarFiltrosDaConta: true,
        });
        if (ins.ok) res.novas++;
        else if (ins.duplicada) res.duplicadas++;
        else res.filtradas++;
      }
    }
  } finally {
    rodando = false;
    // Limpa paginas de consultas que nao existem mais (palavras removidas)
    const chavesAtivas = new Set([
      "lista:vendidos",
      ...cfg.palavras.map((p) => `p:${p.toLowerCase()}`),
    ]);
    for (const k of Object.keys(estado.paginas)) {
      if (!k.startsWith("n:") && !chavesAtivas.has(k)) delete estado.paginas[k];
    }
    if (Object.keys(estado.paginas).length > 300) estado.paginas = {};
    estado.ultima = new Date().toISOString();
    estado.ultima_novas = res.novas;
    estado.total += res.novas;
    estado.ultimo_erro = erros.length && res.lidas === 0 ? erros.join(" | ").slice(0, 400) : null;
    gravarChave(CHAVE_ESTADO, JSON.stringify(estado));
  }
  if (erros.length && res.lidas === 0) res.erro = erros.join(" | ");
  return res;
}

// ---------- Comissoes ----------

export interface VendaShopee {
  data: number;
  status: string;
  produto: string;
  imagem: string;
  valorItem: number;
  qtd: number;
  comissao: number;
  loja: string;
}

export interface RelatorioComissoes {
  dias: number;
  pedidos: number;
  itens: number;
  totalComissao: number;
  porStatus: Record<string, { pedidos: number; comissao: number }>;
  topProdutos: Array<{ produto: string; qtd: number; comissao: number }>;
  vendas: VendaShopee[];
  incompleto: boolean;
}

interface NoConversao {
  purchaseTime: number;
  conversionStatus: string;
  totalCommission: string;
  orders: Array<{
    orderStatus: string;
    items: Array<{
      itemName: string;
      itemPrice: string;
      qty: number;
      imageUrl: string;
      shopName: string;
      itemTotalCommission: string;
    }>;
  }>;
}

export async function relatorioComissoes(dias: number): Promise<RelatorioComissoes> {
  const d = Math.min(90, Math.max(1, Math.floor(dias)));
  const fim = Math.floor(Date.now() / 1000);
  const inicio = fim - d * 86400;
  const campos =
    "nodes{purchaseTime conversionStatus totalCommission orders{orderStatus items{itemName itemPrice qty imageUrl shopName itemTotalCommission}}} pageInfo{hasNextPage scrollId}";
  const nos: NoConversao[] = [];
  let scrollId = "";
  let incompleto = false;
  for (let pag = 0; pag < 10; pag++) {
    const args = scrollId
      ? `scrollId:${JSON.stringify(scrollId)},limit:500`
      : `purchaseTimeStart:${inicio},purchaseTimeEnd:${fim},limit:500`;
    const r = await consultar<{
      conversionReport: { nodes: NoConversao[]; pageInfo: { hasNextPage: boolean; scrollId: string } };
    }>(`{conversionReport(${args}){${campos}}}`);
    nos.push(...(r.conversionReport?.nodes || []));
    if (!r.conversionReport?.pageInfo?.hasNextPage || !r.conversionReport.pageInfo.scrollId) break;
    scrollId = r.conversionReport.pageInfo.scrollId;
    if (pag === 9) incompleto = true;
  }

  const porStatus: RelatorioComissoes["porStatus"] = {};
  const top = new Map<string, { produto: string; qtd: number; comissao: number }>();
  const vendas: VendaShopee[] = [];
  let total = 0;
  let itens = 0;
  for (const n of nos) {
    const st = (n.conversionStatus || "DESCONHECIDO").toUpperCase();
    const com = num(n.totalCommission);
    porStatus[st] = porStatus[st] || { pedidos: 0, comissao: 0 };
    porStatus[st].pedidos++;
    porStatus[st].comissao += com;
    if (st !== "CANCELLED") total += com;
    for (const o of n.orders || []) {
      for (const it of o.items || []) {
        itens += it.qty || 1;
        const c = num(it.itemTotalCommission);
        vendas.push({
          data: n.purchaseTime,
          status: (o.orderStatus || st).toUpperCase(),
          produto: it.itemName,
          imagem: it.imageUrl || "",
          valorItem: num(it.itemPrice),
          qtd: it.qty || 1,
          comissao: c,
          loja: it.shopName || "",
        });
        const t = top.get(it.itemName) || { produto: it.itemName, qtd: 0, comissao: 0 };
        t.qtd += it.qty || 1;
        t.comissao += c;
        top.set(it.itemName, t);
      }
    }
  }
  vendas.sort((a, b) => b.data - a.data);
  return {
    dias: d,
    pedidos: nos.length,
    itens,
    totalComissao: Math.round(total * 100) / 100,
    porStatus,
    topProdutos: Array.from(top.values())
      .sort((a, b) => b.comissao - a.comissao)
      .slice(0, 10),
    vendas: vendas.slice(0, 200),
    incompleto,
  };
}
