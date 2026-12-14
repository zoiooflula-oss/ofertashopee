"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, RotateCcw, Save, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { useIdentidade } from "@/components/identidade";

const PADRAO = { nome: "OD Oferta", cor: "#22366a", corDestaque: "#d9722b" };

/** Paletas prontas (principal + destaque). */
const PALETAS: Array<{ nome: string; cor: string; destaque: string }> = [
  { nome: "Coruja (padrão)", cor: "#22366a", destaque: "#d9722b" },
  { nome: "Verde oferta", cor: "#14532d", destaque: "#f59e0b" },
  { nome: "Roxo", cor: "#4c1d95", destaque: "#ec4899" },
  { nome: "Vermelho", cor: "#991b1b", destaque: "#f97316" },
  { nome: "Preto e amarelo", cor: "#18181b", destaque: "#eab308" },
  { nome: "Azul e ciano", cor: "#1e3a8a", destaque: "#06b6d4" },
  { nome: "Rosa", cor: "#9d174d", destaque: "#8b5cf6" },
  { nome: "Laranja", cor: "#9a3412", destaque: "#0ea5e9" },
];

function lerArquivo(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = () => reject(new Error("Não consegui ler o arquivo."));
    r.readAsDataURL(f);
  });
}

export default function PersonalizarPage() {
  const atual = useIdentidade();
  const [nome, setNome] = useState(atual.nome);
  const [cor, setCor] = useState(atual.cor);
  const [corDestaque, setCorDestaque] = useState(atual.corDestaque);
  const [mascoteNovo, setMascoteNovo] = useState<string>("");
  const [removerMascote, setRemoverMascote] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNome(atual.nome);
    setCor(atual.cor);
    setCorDestaque(atual.corDestaque);
  }, [atual.nome, atual.cor, atual.corDestaque]);

  const mascotePrevia = mascoteNovo || (removerMascote ? "" : atual.mascote) || "/marca/coruja-rosto.webp";
  const mascoteProprio = Boolean(mascoteNovo || (!removerMascote && atual.mascote));

  async function escolherArquivo(f: File | undefined) {
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) {
      setMsg({ tipo: "erro", texto: "A imagem passa de 8 MB. Use uma menor." });
      return;
    }
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(f.type)) {
      setMsg({ tipo: "erro", texto: "Use uma imagem PNG, JPG, WebP ou GIF." });
      return;
    }
    setMascoteNovo(await lerArquivo(f));
    setRemoverMascote(false);
    setMsg(null);
  }

  async function salvar(corpo: Record<string, unknown>, sucesso: string) {
    setSalvando(true);
    setMsg(null);
    try {
      const r = await fetch("/api/identidade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
      if (!r.ok || !d.ok) throw new Error(d.erro || "Não consegui salvar.");
      setMsg({ tipo: "ok", texto: sucesso });
      // Recarrega para o menu, as cores e o mascote mudarem em todo o painel
      setTimeout(() => window.location.reload(), 700);
    } catch (e) {
      setMsg({ tipo: "erro", texto: e instanceof Error ? e.message : "Não consegui salvar." });
      setSalvando(false);
    }
  }

  const textoSobre = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.6 ? "#141a2e" : "#ffffff";
  };

  return (
    <div className="space-y-6">
      <PageHeader
        sobrelinha="Personalizar"
        titulo="Personalizar"
        subtitulo="Deixe o sistema com a sua cara: nome, mascote e cores. Fica salvo neste computador (pasta dados) e atualizar o sistema não apaga nada do que você escolher."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* Nome */}
          <section className="caixa p-5">
            <h2 className="font-display text-lg font-bold text-tinta">Nome do sistema</h2>
            <p className="mt-1 text-sm text-tinta-2">Aparece no menu, na tela de entrada e na aba do navegador.</p>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={40}
              placeholder={PADRAO.nome}
              className="campo mt-3 max-w-md"
            />
          </section>

          {/* Mascote */}
          <section className="caixa p-5">
            <h2 className="font-display text-lg font-bold text-tinta">Mascote</h2>
            <p className="mt-1 text-sm text-tinta-2">
              PNG, JPG, WebP ou GIF (GIF e WebP animados continuam animados). Quadrada fica melhor. Até 8 MB.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <span className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-[22px] bg-white shadow-[0_0_0_1px_rgba(20,26,46,0.1)]">
                <img
                  src={mascotePrevia}
                  alt="Prévia do mascote"
                  className={`h-full w-full ${mascoteProprio ? "object-contain" : "object-cover"}`}
                />
              </span>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={arquivoRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => escolherArquivo(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => arquivoRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-linha bg-superficie px-4 text-sm font-semibold text-tinta hover:border-linha-forte"
                >
                  <ImagePlus className="h-4 w-4" />
                  Escolher imagem
                </button>
                {mascoteProprio && (
                  <button
                    type="button"
                    onClick={() => {
                      setMascoteNovo("");
                      setRemoverMascote(true);
                      if (arquivoRef.current) arquivoRef.current.value = "";
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-linha px-4 text-sm font-semibold text-tinta-2 hover:text-tinta"
                  >
                    <Trash2 className="h-4 w-4" />
                    Voltar para a coruja
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Cores */}
          <section className="caixa p-5">
            <h2 className="font-display text-lg font-bold text-tinta">Cores</h2>
            <p className="mt-1 text-sm text-tinta-2">
              A principal pinta botões e destaques; a de detalhe, selos e avisos. Escolha uma paleta pronta ou as suas.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PALETAS.map((p) => {
                const escolhida = p.cor === cor && p.destaque === corDestaque;
                return (
                  <button
                    key={p.nome}
                    type="button"
                    onClick={() => {
                      setCor(p.cor);
                      setCorDestaque(p.destaque);
                    }}
                    className={`flex items-center gap-2 rounded-[12px] border p-2 text-left text-xs font-semibold ${
                      escolhida ? "border-acao ring-2 ring-[color:var(--acao)]/20" : "border-linha hover:border-linha-forte"
                    }`}
                  >
                    <span className="flex shrink-0 overflow-hidden rounded-full">
                      <span className="h-6 w-4" style={{ backgroundColor: p.cor }} />
                      <span className="h-6 w-4" style={{ backgroundColor: p.destaque }} />
                    </span>
                    <span className="truncate text-tinta-2">{p.nome}</span>
                    {escolhida && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-acao" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-6">
              <label className="flex items-center gap-3 text-sm font-semibold text-tinta">
                <input
                  type="color"
                  value={cor}
                  onChange={(e) => setCor(e.target.value)}
                  className="h-10 w-14 cursor-pointer rounded-[8px] border border-linha bg-superficie p-1"
                />
                Cor principal <span className="num font-normal text-tinta-3">{cor}</span>
              </label>
              <label className="flex items-center gap-3 text-sm font-semibold text-tinta">
                <input
                  type="color"
                  value={corDestaque}
                  onChange={(e) => setCorDestaque(e.target.value)}
                  className="h-10 w-14 cursor-pointer rounded-[8px] border border-linha bg-superficie p-1"
                />
                Cor de detalhe <span className="num font-normal text-tinta-3">{corDestaque}</span>
              </label>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={salvando}
              onClick={() =>
                salvar(
                  {
                    nome,
                    cor,
                    cor_destaque: corDestaque,
                    ...(mascoteNovo ? { mascote_base64: mascoteNovo } : {}),
                    ...(removerMascote ? { remover_mascote: true } : {}),
                  },
                  "Salvo! Aplicando no painel..."
                )
              }
              className="inline-flex h-11 items-center gap-2 rounded-[11px] bg-acao px-6 text-sm font-semibold text-acao-texto hover:bg-acao-forte disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {salvando ? "Salvando..." : "Salvar"}
            </button>
            <button
              type="button"
              disabled={salvando}
              onClick={() => salvar({ restaurar: true }, "Voltou para o padrão. Aplicando...")}
              className="inline-flex h-11 items-center gap-2 rounded-[11px] border border-linha px-5 text-sm font-semibold text-tinta-2 hover:text-tinta disabled:opacity-60"
            >
              <RotateCcw className="h-4 w-4" />
              Voltar ao padrão
            </button>
            {msg && (
              <p className={`text-sm font-semibold ${msg.tipo === "ok" ? "text-ok" : "text-erro"}`}>{msg.texto}</p>
            )}
          </div>
        </div>

        {/* Previa */}
        <aside className="caixa h-fit p-5 lg:sticky lg:top-6">
          <p className="sobrelinha">Prévia</p>
          <div className="mt-3 overflow-hidden rounded-[16px] border border-linha bg-fundo">
            <div className="flex items-center gap-3 border-b border-linha bg-superficie p-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[11px] bg-white shadow-[0_0_0_1px_rgba(20,26,46,0.08)]">
                <img
                  src={mascotePrevia}
                  alt=""
                  className={`h-full w-full ${mascoteProprio ? "object-contain" : "object-cover"}`}
                />
              </span>
              <span className="truncate font-display text-lg font-extrabold text-tinta">{nome.trim() || PADRAO.nome}</span>
            </div>
            <div
              className="m-3 rounded-[14px] p-4 text-white"
              style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${cor} 75%, #000) 0%, ${cor} 100%)` }}
            >
              <p className="text-xs font-semibold opacity-80">HOJE</p>
              <p className="mt-1 font-display text-base font-bold">Hoje no {nome.trim() || PADRAO.nome}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 px-3 pb-4">
              <span
                className="inline-flex h-9 items-center rounded-[10px] px-4 text-sm font-semibold"
                style={{ backgroundColor: cor, color: textoSobre(cor) }}
              >
                Botão
              </span>
              <span
                className="inline-flex h-7 items-center rounded-full px-3 text-xs font-bold"
                style={{ backgroundColor: `color-mix(in srgb, ${corDestaque} 14%, transparent)`, color: corDestaque }}
              >
                -35% OFF
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
