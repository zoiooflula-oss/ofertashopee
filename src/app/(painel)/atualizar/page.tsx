"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Download, Loader2, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";

interface StatusAtualizacao {
  estado: "rodando" | "concluido" | "erro";
  etapa: string;
  mensagem: string;
  inicio: string;
  atualizado_em: string;
}

interface Verificacao {
  em: string;
  do_seu_github: string[];
  do_autor: string[];
  total: number;
  autor_configurado: boolean;
  erros: string[];
}

interface Info {
  suportado: boolean;
  motivo: string;
  versao: { commit: string; data: string; titulo: string } | null;
  status: StatusAtualizacao | null;
  rodando: boolean;
  verificacao?: Verificacao;
}

function dataBR(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

export default function AtualizarPage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [verificacao, setVerificacao] = useState<Verificacao | null>(null);
  const [acompanhando, setAcompanhando] = useState(false);
  const [foraDoAr, setForaDoAr] = useState(false);
  const [erro, setErro] = useState("");
  const inicioClique = useRef(0);

  const carregar = useCallback(async (verificar = false) => {
    const res = await fetch(`/api/sistema/atualizacao${verificar ? "?verificar=1" : ""}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = (await res.json()) as Info;
    setInfo(d);
    if (d.verificacao) setVerificacao(d.verificacao);
    return d;
  }, []);

  useEffect(() => {
    carregar()
      .then((d) => {
        if (d.rodando) setAcompanhando(true);
      })
      .catch(() => setErro("Não consegui ler a versão do sistema."));
  }, [carregar]);

  // Enquanto atualiza: o painel cai e volta. Fica perguntando ate ele voltar com o resultado.
  useEffect(() => {
    if (!acompanhando) return;
    const id = window.setInterval(async () => {
      try {
        const d = await carregar();
        setForaDoAr(false);
        const s = d.status;
        const terminou = s && s.estado !== "rodando" && Date.parse(s.atualizado_em) >= inicioClique.current - 5_000;
        if (terminou) {
          setAcompanhando(false);
          setVerificacao(null);
          if (s.estado === "concluido") window.setTimeout(() => window.location.reload(), 2_500);
        }
      } catch {
        setForaDoAr(true); // servidor desligado durante a atualizacao: normal
      }
    }, 3_000);
    return () => window.clearInterval(id);
  }, [acompanhando, carregar]);

  async function verificar() {
    setErro("");
    setVerificando(true);
    try {
      await carregar(true);
    } catch {
      setErro("Não consegui procurar atualização agora.");
    } finally {
      setVerificando(false);
    }
  }

  async function atualizar() {
    const ok = window.confirm(
      "O sistema vai desligar, baixar a versão nova e ligar de novo sozinho.\n\n" +
        "Leva de 1 a 5 minutos. Nesse tempo o painel sai do ar e os envios pausam.\n\nAtualizar agora?"
    );
    if (!ok) return;
    setErro("");
    inicioClique.current = Date.now();
    const res = await fetch("/api/sistema/atualizacao", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => null);
    const d = res ? ((await res.json().catch(() => ({}))) as { ok?: boolean; erro?: string }) : { erro: "" };
    if (!res || !res.ok || !d.ok) {
      setErro(d.erro || "Não consegui abrir o atualizador.");
      return;
    }
    setAcompanhando(true);
    carregar().catch(() => {});
  }

  const s = info?.status;
  const rodando = acompanhando || Boolean(info?.rodando);

  return (
    <div className="space-y-6">
      <PageHeader
        sobrelinha="Sistema"
        titulo="Atualizar o Pega Oferta"
        subtitulo="Baixa a versão mais nova do seu GitHub (e as novidades do autor original), instala e liga o sistema de novo. Seu histórico, grupos e WhatsApp continuam."
      />

      {erro && (
        <div className="flex items-center gap-2 rounded-[14px] border border-vermelho/30 bg-vermelho/10 px-4 py-3 text-sm font-medium text-vermelho">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {info && !info.suportado && (
        <div className="flex items-center gap-2 rounded-[14px] border border-linha bg-superficie px-4 py-3 text-sm text-tinta">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{info.motivo}</span>
        </div>
      )}

      <section className="space-y-4 rounded-[18px] bg-superficie p-6 shadow-[var(--sombra-card)]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-tinta-3">Versão instalada</p>
          {info?.versao ? (
            <>
              <p className="mt-1 font-display text-lg font-bold text-tinta">{info.versao.titulo}</p>
              <p className="text-sm text-tinta-3">
                {dataBR(info.versao.data)} · <span className="font-mono">{info.versao.commit}</span>
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-tinta-3">{info ? "Sem informação de versão." : "Carregando..."}</p>
          )}
        </div>

        {rodando ? (
          <div className="flex items-start gap-3 rounded-[14px] border border-linha bg-fundo p-4">
            <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-tinta" />
            <div className="text-sm text-tinta">
              <p className="font-semibold">Atualizando…</p>
              <p className="text-tinta-2">
                {foraDoAr
                  ? "O painel está reiniciando. Esta página volta sozinha quando ele ligar de novo."
                  : s?.etapa || "Abrindo o atualizador"}
              </p>
              <p className="mt-1 text-xs text-tinta-3">
                Uma janela “Pega Oferta - atualizando” mostra os detalhes. Não feche nem desligue o computador.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={verificar}
              disabled={verificando || !info?.suportado}
              className="btn-secundario"
            >
              {verificando ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {verificando ? "Procurando..." : "Procurar atualização"}
            </button>
            <button type="button" onClick={atualizar} disabled={!info?.suportado} className="btn-primario">
              <Download className="h-4 w-4" />
              Atualizar agora
            </button>
          </div>
        )}

        {!rodando && verificacao && (
          <div className="rounded-[14px] border border-linha bg-fundo p-4 text-sm text-tinta">
            {verificacao.erros.map((e) => (
              <p key={e} className="mb-2 flex items-center gap-2 text-vermelho">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {e}
              </p>
            ))}
            {verificacao.total === 0 ? (
              <p className="flex items-center gap-2">
                <Check className="h-4 w-4 text-verde" />
                Você já está com a versão mais nova.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="font-semibold">{verificacao.total} novidade(s) para instalar:</p>
                {verificacao.do_seu_github.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-tinta-3">Do seu GitHub</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {verificacao.do_seu_github.slice(0, 15).map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {verificacao.do_autor.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-tinta-3">Do autor original</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {verificacao.do_autor.slice(0, 15).map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {!rodando && s && s.estado !== "rodando" && (
          <div
            className={`flex items-start gap-2 rounded-[14px] border px-4 py-3 text-sm ${
              s.estado === "concluido"
                ? "border-verde/30 bg-verde/10 text-verde"
                : "border-vermelho/30 bg-vermelho/10 text-vermelho"
            }`}
          >
            {s.estado === "concluido" ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>
              Última atualização ({dataBR(s.atualizado_em)}):{" "}
              {s.estado === "concluido" ? s.mensagem || "concluída." : `falhou em “${s.etapa}”. ${s.mensagem}`}
            </span>
          </div>
        )}
      </section>

      <p className="text-xs text-tinta-3">
        Antes de mexer em qualquer coisa, o atualizador faz backup do banco em <code>backups\</code>. Se as novidades do
        autor baterem com as suas melhorias, ele para sem alterar nada e avisa aqui.
      </p>
    </div>
  );
}
