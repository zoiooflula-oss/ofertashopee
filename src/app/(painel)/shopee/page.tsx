"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  Plus,
  Save,
  Search,
  ShoppingBag,
  Star,
  Wallet,
  Zap,
} from "lucide-react";

// ---------- Tipos (espelham src/lib/shopee-ofertas.ts) ----------

interface Produto {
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
  lojaTipo: number[];
  imagem: string;
  linkProduto: string;
  linkAfiliado: string;
}

interface ConfigColeta {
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

interface DadosColeta {
  config: ConfigColeta;
  estado: { ultima: string | null; ultima_novas: number; ultimo_erro: string | null; total: number };
  api: boolean;
  nichos: Array<{ id: string; nome: string }>;
}

interface Relatorio {
  dias: number;
  pedidos: number;
  itens: number;
  totalComissao: number;
  porStatus: Record<string, { pedidos: number; comissao: number }>;
  topProdutos: Array<{ produto: string; qtd: number; comissao: number }>;
  vendas: Array<{
    data: number;
    status: string;
    produto: string;
    imagem: string;
    valorItem: number;
    qtd: number;
    comissao: number;
    loja: string;
  }>;
  incompleto: boolean;
}

type Aba = "buscar" | "coleta" | "link" | "comissoes";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const STATUS_VENDA: Record<string, { nome: string; cor: string }> = {
  PENDING: { nome: "Pendente", cor: "bg-amber-500/15 text-amber-600" },
  COMPLETED: { nome: "Concluída", cor: "bg-ok-fundo text-ok" },
  CANCELLED: { nome: "Cancelada", cor: "bg-erro-fundo text-erro" },
  UNPAID: { nome: "Não paga", cor: "bg-rebaixo text-tinta-3" },
};

const inputCls =
  "w-full rounded-[10px] border border-linha-forte bg-superficie px-3 py-2.5 text-sm text-tinta outline-none focus:border-fogo";
const btnSec =
  "inline-flex h-10 items-center gap-2 rounded-[10px] border border-linha-forte bg-superficie px-4 text-sm font-semibold text-tinta transition hover:border-fogo disabled:opacity-50";
const btnPri =
  "glow-fogo inline-flex h-10 items-center gap-2 rounded-[10px] bg-fogo px-4 text-sm font-semibold text-white transition hover:bg-fogo-2 disabled:opacity-50";

function Aviso({ tipo, children }: { tipo: "ok" | "erro" | "info"; children: React.ReactNode }) {
  const cls =
    tipo === "ok"
      ? "border-ok/30 bg-ok-fundo text-ok"
      : tipo === "erro"
      ? "border-erro/30 bg-erro-fundo text-erro"
      : "border-linha-forte bg-rebaixo text-tinta-2";
  const Icone = tipo === "ok" ? Check : AlertTriangle;
  return (
    <div className={`mb-5 flex items-start gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium ${cls}`}>
      <Icone className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

// ---------- Cartao de produto ----------

function CartaoProduto({
  p,
  acao,
}: {
  p: Produto;
  acao?: React.ReactNode;
}) {
  const destaque = p.lojaTipo.includes(1) ? "Shopee Mall" : p.lojaTipo.length ? "Loja indicada" : "";
  return (
    <article className="cartao group flex flex-col overflow-hidden transition hover:border-fogo/50">
      <div className="relative aspect-square w-full overflow-hidden bg-rebaixo">
        {p.imagem ? (
          <img src={p.imagem} alt={p.nome} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center text-tinta-3">
            <ShoppingBag className="h-8 w-8 opacity-40" />
          </div>
        )}
        {p.desconto > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-fogo px-2.5 py-0.5 text-[11px] font-bold text-white">
            -{p.desconto}%
          </span>
        )}
        {destaque && (
          <span className="absolute right-3 top-3 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
            {destaque}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-tinta" title={p.nome}>
          {p.nome}
        </h3>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="num text-lg font-extrabold text-tinta">{brl(p.preco)}</span>
          {p.precoAntigo && <span className="num text-xs text-tinta-3 line-through">{brl(p.precoAntigo)}</span>}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-[10px] bg-rebaixo/60 p-2.5 text-xs">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-tinta-3">Você ganha</div>
            <div className="num font-bold text-ok">
              {brl(p.comissaoValor)} <span className="font-medium text-tinta-3">({p.comissaoPct}%)</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-tinta-3">Vendidos</div>
            <div className="num font-bold text-tinta">
              {p.vendas.toLocaleString("pt-BR")}
              {p.nota > 0 && (
                <span className="ml-1.5 inline-flex items-center gap-0.5 font-medium text-tinta-3">
                  <Star className="h-3 w-3 fill-current text-amber-500" />
                  {p.nota}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="mt-1.5 truncate text-[11px] text-tinta-3" title={p.loja}>
          {p.loja}
        </div>
        <div className="mt-auto flex items-center gap-1.5 pt-3">
          {acao}
          <a
            href={p.linkAfiliado}
            target="_blank"
            rel="noreferrer"
            title="Abrir com o seu link"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-linha bg-superficie text-tinta-2 hover:text-tinta"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}

function BotaoFila({ itemId, origem }: { itemId: string; origem?: "link" }) {
  const [estado, setEstado] = useState<"livre" | "enviando" | "ok" | "erro">("livre");
  const [msg, setMsg] = useState("");
  async function enviar() {
    setEstado("enviando");
    const r = await fetch("/api/shopee/adicionar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, origem }),
    });
    const d = (await r.json().catch(() => ({}))) as { erro?: string; duplicada?: boolean };
    if (r.ok) {
      setEstado("ok");
      setMsg("Na fila");
    } else {
      setEstado("erro");
      setMsg(d.duplicada ? "Já está na fila" : d.erro || "Erro");
    }
  }
  if (estado === "ok" || estado === "erro") {
    return (
      <span
        className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] text-xs font-semibold ${
          estado === "ok" ? "bg-ok-fundo text-ok" : "bg-rebaixo text-tinta-3"
        }`}
        title={msg}
      >
        {estado === "ok" && <Check className="h-3.5 w-3.5" />}
        <span className="truncate">{msg}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={enviar}
      disabled={estado === "enviando"}
      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-acao px-3 text-xs font-semibold text-acao-texto hover:bg-acao-forte disabled:opacity-50"
    >
      {estado === "enviando" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
      <span>Mandar pra fila</span>
    </button>
  );
}

// ---------- Aba: Buscar ----------

function AbaBuscar() {
  const [q, setQ] = useState("");
  const [ordem, setOrdem] = useState("vendas");
  const [lista, setLista] = useState("");
  const [pagina, setPagina] = useState(1);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [temMais, setTemMais] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [buscou, setBuscou] = useState(false);

  async function buscar(pag: number, listaUsada = lista) {
    if (!q.trim() && !listaUsada) {
      setErro("Digite o nome de um produto ou escolha uma lista pronta.");
      return;
    }
    setCarregando(true);
    setErro("");
    setAviso("");
    const p = new URLSearchParams({ q: q.trim(), ordem, pagina: String(pag) });
    if (listaUsada) p.set("lista", listaUsada);
    try {
      const r = await fetch(`/api/shopee/buscar?${p}`);
      const d = (await r.json()) as { produtos?: Produto[]; temMais?: boolean; erro?: string; aviso?: string };
      if (!r.ok) throw new Error(d.erro || "Falha na busca.");
      setProdutos(d.produtos || []);
      setTemMais(Boolean(d.temMais));
      setPagina(pag);
      setAviso(d.aviso || "");
      setBuscou(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha na busca.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          buscar(1);
        }}
        className="cartao mb-5 grid grid-cols-1 gap-3 p-4 md:grid-cols-12"
      >
        <div className="md:col-span-5">
          <label className="mb-1.5 block text-xs font-semibold text-tinta-2">Produto</label>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: air fryer, fone bluetooth, tênis" className={inputCls} />
        </div>
        <div className="md:col-span-3">
          <label className="mb-1.5 block text-xs font-semibold text-tinta-2">Ordenar por</label>
          <select value={ordem} onChange={(e) => setOrdem(e.target.value)} className={inputCls}>
            <option value="vendas">Mais vendidos</option>
            <option value="comissao">Maior comissão</option>
            <option value="menor_preco">Menor preço</option>
            <option value="maior_preco">Maior preço</option>
            <option value="relevancia">Relevância</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-tinta-2">Lista pronta</label>
          <select value={lista} onChange={(e) => setLista(e.target.value)} className={inputCls}>
            <option value="">Nenhuma</option>
            <option value="mais_vendidos">Em alta</option>
            <option value="maior_comissao">Maior comissão (com produto)</option>
          </select>
        </div>
        <div className="flex items-end md:col-span-2">
          <button type="submit" disabled={carregando} className={`${btnPri} w-full justify-center`}>
            {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>Buscar</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-2 md:col-span-12">
          <span className="text-xs text-tinta-3">Atalhos:</span>
          <button type="button" onClick={() => { setLista("mais_vendidos"); setQ(""); buscar(1, "mais_vendidos"); }} className="text-xs font-semibold text-fogo hover:underline">
            Em alta na Shopee agora
          </button>
        </div>
      </form>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="info">{aviso}</Aviso>}

      {!buscou && !erro && (
        <div className="caixa hachura p-12 text-center">
          <Search className="mx-auto h-8 w-8 text-fogo" />
          <p className="mt-3 text-[15px] font-semibold text-tinta">Procure qualquer produto da Shopee</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-tinta-3">
            Os resultados vêm direto da API oficial, já com o seu link de afiliado e quanto você ganha por venda.
          </p>
        </div>
      )}

      {buscou && produtos.length === 0 && !carregando && <Aviso tipo="info">Nada encontrado. Tente outro nome.</Aviso>}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
        {produtos.map((p) => (
          <CartaoProduto key={p.itemId} p={p} acao={<BotaoFila itemId={p.itemId} />} />
        ))}
      </div>

      {buscou && (pagina > 1 || temMais) && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <button type="button" className={btnSec} disabled={pagina <= 1 || carregando} onClick={() => buscar(pagina - 1)}>
            Anterior
          </button>
          <span className="num text-sm text-tinta-2">Página {pagina}</span>
          <button type="button" className={btnSec} disabled={!temMais || carregando} onClick={() => buscar(pagina + 1)}>
            Próxima
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Aba: Coleta automatica ----------

function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-tinta-2">{rotulo}</label>
      {children}
      {ajuda && <p className="mt-1 text-[11px] text-tinta-3">{ajuda}</p>}
    </div>
  );
}

function Interruptor({ ligado, aoMudar, rotulo }: { ligado: boolean; aoMudar: (v: boolean) => void; rotulo: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-tinta">
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        onClick={() => aoMudar(!ligado)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${ligado ? "bg-ok" : "bg-linha-forte"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${ligado ? "left-[22px]" : "left-0.5"}`} />
      </button>
      <span>{rotulo}</span>
    </label>
  );
}

function AbaColeta() {
  const [dados, setDados] = useState<DadosColeta | null>(null);
  const [cfg, setCfg] = useState<ConfigColeta | null>(null);
  const [palavrasTxt, setPalavrasTxt] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [rodando, setRodando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);

  const aplicar = useCallback((d: DadosColeta) => {
    setDados(d);
    setCfg(d.config);
    setPalavrasTxt(d.config.palavras.join(", "));
  }, []);

  useEffect(() => {
    fetch("/api/shopee/coleta")
      .then((r) => r.json())
      .then(aplicar)
      .catch(() => setMsg({ tipo: "erro", texto: "Não consegui carregar a configuração." }));
  }, [aplicar]);

  if (!cfg || !dados) return <Loader2 className="h-5 w-5 animate-spin text-tinta-3" />;

  const set = <K extends keyof ConfigColeta>(k: K, v: ConfigColeta[K]) => setCfg({ ...cfg, [k]: v });
  const numero = (k: keyof ConfigColeta) => (e: React.ChangeEvent<HTMLInputElement>) =>
    set(k, (Number(e.target.value.replace(",", ".")) || 0) as never);

  function cfgParaSalvar(): ConfigColeta {
    return {
      ...cfg!,
      palavras: palavrasTxt
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }

  async function salvar() {
    setSalvando(true);
    setMsg(null);
    try {
      const r = await fetch("/api/shopee/coleta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfgParaSalvar()),
      });
      aplicar(await r.json());
      setMsg({ tipo: "ok", texto: "Configuração salva." });
    } finally {
      setSalvando(false);
    }
  }

  async function rodarAgora() {
    setRodando(true);
    setMsg(null);
    try {
      await fetch("/api/shopee/coleta", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfgParaSalvar()),
      });
      const r = await fetch("/api/shopee/coleta", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = (await r.json()) as DadosColeta & {
        resultado: { executada: boolean; motivo?: string; lidas: number; novas: number; duplicadas: number; filtradas: number; erro?: string };
      };
      aplicar(d);
      const res = d.resultado;
      if (!res.executada) setMsg({ tipo: "info", texto: res.motivo || "Nada a fazer." });
      else if (res.erro) setMsg({ tipo: "erro", texto: res.erro });
      else
        setMsg({
          tipo: res.novas ? "ok" : "info",
          texto: `${res.lidas} produtos lidos: ${res.novas} entraram na fila, ${res.duplicadas} já estavam, ${res.filtradas} ficaram fora dos filtros.`,
        });
    } finally {
      setRodando(false);
    }
  }

  const ultima = dados.estado.ultima ? new Date(dados.estado.ultima).toLocaleString("pt-BR") : "nunca";

  return (
    <div className="space-y-5">
      {!dados.api && <Aviso tipo="erro">Configure o AppID e a Secret da API da Shopee em Contas de Afiliado.</Aviso>}
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}

      <div className="cartao flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Interruptor ligado={cfg.ativo} aoMudar={(v) => set("ativo", v)} rotulo={cfg.ativo ? "Coleta automática ligada" : "Coleta automática desligada"} />
          <p className="mt-2 text-xs text-tinta-3">
            Última coleta: <strong className="text-tinta-2">{ultima}</strong>
            {dados.estado.ultima && <> · {dados.estado.ultima_novas} novas</>} · Total trazido: {dados.estado.total}
          </p>
          {dados.estado.ultimo_erro && <p className="mt-1 text-xs text-erro">Último erro: {dados.estado.ultimo_erro}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={rodarAgora} disabled={rodando || !dados.api} className={btnSec}>
            {rodando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>Coletar agora</span>
          </button>
          <button type="button" onClick={salvar} disabled={salvando} className={btnPri}>
            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Salvar</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="cartao space-y-4 p-5">
          <h3 className="font-display text-base font-bold text-tinta">O que buscar</h3>
          <div className="space-y-3">
            <Interruptor ligado={cfg.mais_vendidos} aoMudar={(v) => set("mais_vendidos", v)} rotulo="Produtos em alta na Shopee" />
            <Interruptor ligado={cfg.maior_comissao} aoMudar={(v) => set("maior_comissao", v)} rotulo="Nas palavras e nichos, priorizar maior comissão" />
          </div>
          <Campo rotulo="Palavras-chave" ajuda="Separe por vírgula. A cada rodada, até 4 são sorteadas.">
            <textarea
              value={palavrasTxt}
              onChange={(e) => setPalavrasTxt(e.target.value)}
              rows={3}
              placeholder="air fryer, fone bluetooth, kit maquiagem"
              className={inputCls}
            />
          </Campo>
          <Campo rotulo="Nichos" ajuda="A cada rodada, busca um termo de até 4 nichos marcados.">
            <div className="flex flex-wrap gap-2">
              {dados.nichos.map((n) => {
                const marcado = cfg.nichos.includes(n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => set("nichos", marcado ? cfg.nichos.filter((x) => x !== n.id) : [...cfg.nichos, n.id])}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      marcado ? "border-fogo bg-fogo text-white" : "border-linha-forte bg-superficie text-tinta-2 hover:border-fogo"
                    }`}
                  >
                    {n.nome}
                  </button>
                );
              })}
            </div>
          </Campo>
        </section>

        <section className="cartao space-y-4 p-5">
          <h3 className="font-display text-base font-bold text-tinta">Filtros e ritmo</h3>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Desconto mínimo (%)">
              <input className={`num ${inputCls}`} value={cfg.desconto_min} onChange={numero("desconto_min")} />
            </Campo>
            <Campo rotulo="Comissão mínima (%)">
              <input className={`num ${inputCls}`} value={cfg.comissao_min} onChange={numero("comissao_min")} />
            </Campo>
            <Campo rotulo="Nota mínima (0 a 5)">
              <input className={`num ${inputCls}`} value={cfg.nota_min} onChange={numero("nota_min")} />
            </Campo>
            <Campo rotulo="Vendas mínimas">
              <input className={`num ${inputCls}`} value={cfg.vendas_min} onChange={numero("vendas_min")} />
            </Campo>
            <Campo rotulo="Preço mínimo (R$)" ajuda="0 = sem limite">
              <input className={`num ${inputCls}`} value={cfg.preco_min} onChange={numero("preco_min")} />
            </Campo>
            <Campo rotulo="Preço máximo (R$)" ajuda="0 = sem limite">
              <input className={`num ${inputCls}`} value={cfg.preco_max} onChange={numero("preco_max")} />
            </Campo>
            <Campo rotulo="Buscar a cada (min)" ajuda="Mínimo 5">
              <input className={`num ${inputCls}`} value={cfg.intervalo_min} onChange={numero("intervalo_min")} />
            </Campo>
            <Campo rotulo="Máximo por rodada" ajuda="Ofertas novas por coleta">
              <input className={`num ${inputCls}`} value={cfg.por_rodada} onChange={numero("por_rodada")} />
            </Campo>
          </div>
          <Interruptor
            ligado={cfg.so_lojas_destaque}
            aoMudar={(v) => set("so_lojas_destaque", v)}
            rotulo="Só lojas Shopee Mall ou indicadas"
          />
          <p className="text-[11px] text-tinta-3">
            Também valem as palavras bloqueadas e a faixa de preço de Contas de Afiliado. As ofertas entram na fila como
            &quot;nova&quot;, já com o seu link oficial (s.shopee.com.br).
          </p>
        </section>
      </div>
    </div>
  );
}

// ---------- Aba: Testar link ----------

function AbaLink() {
  const [url, setUrl] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [res, setRes] = useState<{
    ok: boolean;
    erro?: string;
    linkAfiliado?: string;
    urlProduto?: string;
    produto?: Produto | null;
    eraLinkCurto?: boolean;
  } | null>(null);
  const [copiado, setCopiado] = useState(false);

  async function converter(e: React.FormEvent) {
    e.preventDefault();
    setCarregando(true);
    setRes(null);
    try {
      const r = await fetch("/api/shopee/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      setRes(await r.json());
    } catch {
      setRes({ ok: false, erro: "Falha ao converter." });
    } finally {
      setCarregando(false);
    }
  }

  function copiar() {
    if (!res?.linkAfiliado) return;
    navigator.clipboard.writeText(res.linkAfiliado).catch(() => {});
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <div className="max-w-3xl">
      <form onSubmit={converter} className="cartao mb-5 space-y-3 p-5">
        <Campo
          rotulo="Link da Shopee"
          ajuda="Pode ser o link da página do produto ou um link curto (s.shopee.com.br, shope.ee) de outra pessoa."
        >
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://shopee.com.br/..." className={inputCls} />
        </Campo>
        <button type="submit" disabled={carregando || !url.trim()} className={btnPri}>
          {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          <span>Gerar o meu link</span>
        </button>
      </form>

      {res && !res.ok && <Aviso tipo="erro">{res.erro}</Aviso>}
      {res?.ok && (
        <div className="space-y-4">
          <div className="cartao p-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ok">Seu link de afiliado</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded-[8px] bg-rebaixo px-3 py-2 font-mono text-sm text-tinta">{res.linkAfiliado}</code>
              <button type="button" onClick={copiar} className={btnSec}>
                {copiado ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}
                <span>{copiado ? "Copiado" : "Copiar"}</span>
              </button>
            </div>
            <p className="mt-2 text-xs text-tinta-3">
              Gerado pela API oficial com a sua conta: a comissão cai para você.
              {res.eraLinkCurto && " O link curto colado foi aberto até o produto antes de gerar o seu."}
            </p>
          </div>
          {res.produto && (
            <div className="max-w-xs">
              <CartaoProduto p={res.produto} acao={<BotaoFila itemId={res.produto.itemId} origem="link" />} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Aba: Comissoes ----------

function AbaComissoes() {
  const [dias, setDias] = useState(30);
  const [rel, setRel] = useState<Relatorio | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async (d: number) => {
    setCarregando(true);
    setErro("");
    try {
      const r = await fetch(`/api/shopee/comissoes?dias=${d}`);
      const j = (await r.json()) as Relatorio & { erro?: string };
      if (!r.ok) throw new Error(j.erro || "Falha no relatório.");
      setRel(j);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha no relatório.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar(30);
  }, [carregar]);

  const st = (k: string) => rel?.porStatus[k] || { pedidos: 0, comissao: 0 };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => {
              setDias(d);
              carregar(d);
            }}
            className={`h-9 rounded-full border px-4 text-sm font-semibold transition ${
              dias === d ? "border-fogo bg-fogo text-white" : "border-linha-forte bg-superficie text-tinta-2 hover:border-fogo"
            }`}
          >
            Últimos {d} dias
          </button>
        ))}
        {carregando && <Loader2 className="h-4 w-4 animate-spin text-tinta-3" />}
      </div>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {rel && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="cartao p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-tinta-3">Comissão total</div>
              <div className="num mt-2 text-3xl font-extrabold text-ok">{brl(rel.totalComissao)}</div>
              <div className="mt-1 text-xs text-tinta-3">Sem contar canceladas</div>
            </div>
            <div className="cartao p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-tinta-3">Pendente</div>
              <div className="num mt-2 text-3xl font-extrabold text-tinta">{brl(st("PENDING").comissao)}</div>
              <div className="mt-1 text-xs text-tinta-3">{st("PENDING").pedidos} pedidos aguardando entrega</div>
            </div>
            <div className="cartao p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-tinta-3">Concluída</div>
              <div className="num mt-2 text-3xl font-extrabold text-tinta">{brl(st("COMPLETED").comissao)}</div>
              <div className="mt-1 text-xs text-tinta-3">{st("COMPLETED").pedidos} pedidos</div>
            </div>
            <div className="cartao p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-tinta-3">Vendas</div>
              <div className="num mt-2 text-3xl font-extrabold text-tinta">{rel.pedidos}</div>
              <div className="mt-1 text-xs text-tinta-3">
                {rel.itens} itens · {st("CANCELLED").pedidos} canceladas
              </div>
            </div>
          </div>

          {rel.incompleto && <Aviso tipo="info">Muitas vendas no período: mostrando só parte delas.</Aviso>}

          {rel.pedidos === 0 ? (
            <div className="caixa hachura p-12 text-center">
              <Wallet className="mx-auto h-8 w-8 text-fogo" />
              <p className="mt-3 text-[15px] font-semibold text-tinta">Nenhuma venda nesse período</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
              <section className="cartao overflow-hidden xl:col-span-2">
                <h3 className="border-b border-linha px-5 py-3 font-display text-base font-bold text-tinta">Vendas recentes</h3>
                <div className="max-h-[560px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <tbody>
                      {rel.vendas.map((v, i) => {
                        const s = STATUS_VENDA[v.status] || { nome: v.status, cor: "bg-rebaixo text-tinta-3" };
                        return (
                          <tr key={i} className="border-b border-linha last:border-0">
                            <td className="w-14 py-2.5 pl-5">
                              {v.imagem ? (
                                <img src={v.imagem} alt="" className="h-10 w-10 rounded-[8px] object-cover" loading="lazy" />
                              ) : (
                                <div className="h-10 w-10 rounded-[8px] bg-rebaixo" />
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="line-clamp-1 font-medium text-tinta" title={v.produto}>
                                {v.produto}
                              </div>
                              <div className="text-xs text-tinta-3">
                                {new Date(v.data * 1000).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })} ·{" "}
                                {v.qtd}× {brl(v.valorItem)}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.cor}`}>{s.nome}</span>
                            </td>
                            <td className="num py-2.5 pr-5 text-right font-bold text-ok">{brl(v.comissao)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="cartao p-5">
                <h3 className="mb-3 font-display text-base font-bold text-tinta">Produtos que mais renderam</h3>
                <ol className="space-y-2.5">
                  {rel.topProdutos.map((t, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 text-sm">
                      <span className="line-clamp-2 text-tinta-2" title={t.produto}>
                        <span className="num mr-1.5 font-bold text-tinta-3">{i + 1}.</span>
                        {t.produto}
                      </span>
                      <span className="num shrink-0 font-bold text-ok">{brl(t.comissao)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------- Pagina ----------

const ABAS: Array<{ id: Aba; nome: string; icone: React.ComponentType<{ className?: string }> }> = [
  { id: "buscar", nome: "Buscar produtos", icone: Search },
  { id: "coleta", nome: "Coleta automática", icone: Zap },
  { id: "link", nome: "Testar link", icone: Link2 },
  { id: "comissoes", nome: "Comissões", icone: Wallet },
];

export default function ShopeePage() {
  const [aba, setAba] = useState<Aba>("buscar");
  return (
    <div>
      <PageHeader
        sobrelinha="CAPTAÇÃO · API OFICIAL"
        titulo="Shopee Afiliados"
        subtitulo="Busque produtos, colete ofertas sozinho e acompanhe suas comissões direto da API oficial da Shopee, sempre com o seu link."
      />
      <div className="mb-6 flex flex-wrap gap-1 border-b border-linha">
        {ABAS.map((a) => {
          const Icone = a.icone;
          const ativa = aba === a.id;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => setAba(a.id)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                ativa ? "border-fogo text-tinta" : "border-transparent text-tinta-3 hover:text-tinta"
              }`}
            >
              <Icone className="h-4 w-4" />
              {a.nome}
            </button>
          );
        })}
      </div>
      {aba === "buscar" && <AbaBuscar />}
      {aba === "coleta" && <AbaColeta />}
      {aba === "link" && <AbaLink />}
      {aba === "comissoes" && <AbaComissoes />}
    </div>
  );
}
