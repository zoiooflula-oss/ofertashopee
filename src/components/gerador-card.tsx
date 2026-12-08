"use client";

import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";

interface OfertaCard {
  id: string;
  titulo: string;
  loja: string;
  preco: number;
  preco_antigo: number | null;
  desconto_pct: number | null;
  cupom: string;
}

const NOMES_LOJAS: Record<string, string> = {
  amazon: "AMAZON",
  mercadolivre: "MERCADO LIVRE",
  shopee: "SHOPEE",
  aliexpress: "ALIEXPRESS",
  awin: "AWIN",
  outra: "OFERTA VERIFICADA",
};

function brl(v: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
}

function quebrarLinhas(ctx: CanvasRenderingContext2D, texto: string, maxWidth: number): string[] {
  const palavras = texto.split(" ");
  const linhas: string[] = [];
  let atual = "";
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width > maxWidth && atual) {
      linhas.push(atual);
      atual = p;
    } else {
      atual = teste;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.slice(0, 4);
}

export function GeradorCardModal({
  oferta,
  arrobaInicial,
  logoInicial,
  onClose,
}: {
  oferta: OfertaCard;
  arrobaInicial: string;
  logoInicial: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [escuro, setEscuro] = useState(true);
  const [arroba, setArroba] = useState(arrobaInicial || "@odoferta");
  const [fotoOk, setFotoOk] = useState<boolean | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    const desenhar = (imgLogo: HTMLImageElement | null, imgFoto: HTMLImageElement | null) => {
      // Fundo
      ctx.fillStyle = escuro ? "#0d0f12" : "#f5f6f8";
      ctx.fillRect(0, 0, W, H);

      // Hachura diagonal sutil no topo
      ctx.save();
      ctx.strokeStyle = escuro ? "rgba(255,255,255,0.05)" : "rgba(15,20,25,0.06)";
      ctx.lineWidth = 2;
      for (let i = -H; i < W + H; i += 28) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i - 600, 600);
        ctx.stroke();
      }
      ctx.restore();

      // Card central
      const cardX = 70;
      const cardY = 110;
      const cardW = W - 140;
      const cardH = 1700;
      const margem = cardX + 60;
      const larguraUtil = cardW - 120;

      ctx.fillStyle = escuro ? "#15181d" : "#ffffff";
      ctx.strokeStyle = escuro ? "#262b33" : "#e3e6eb";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 48);
      ctx.fill();
      ctx.stroke();

      // Logo + @ no topo do card
      const topY = cardY + 80;
      if (imgLogo) {
        const size = 84;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(margem, topY - 42, size, size, 20);
        ctx.clip();
        ctx.drawImage(imgLogo, margem, topY - 42, size, size);
        ctx.restore();
        ctx.fillStyle = escuro ? "#eceef2" : "#0f1419";
        ctx.font = "700 36px sans-serif";
        ctx.fillText(arroba, margem + 108, topY + 12);
      } else {
        ctx.fillStyle = escuro ? "#eceef2" : "#0f1419";
        ctx.font = "700 40px sans-serif";
        ctx.fillText(arroba, margem, topY + 12);
      }

      // Badge da loja
      const badgeY = cardY + 160;
      const lojaTxt = NOMES_LOJAS[oferta.loja] || "OFERTA";
      ctx.font = "700 26px monospace";
      const wLoja = ctx.measureText(lojaTxt).width + 70;
      ctx.fillStyle = escuro ? "#18203a" : "#edf1fd";
      ctx.beginPath();
      ctx.roundRect(margem, badgeY, wLoja, 62, 31);
      ctx.fill();
      ctx.fillStyle = escuro ? "#8ea6ff" : "#3e63dd";
      ctx.fillText(lojaTxt, margem + 35, badgeY + 40);

      // Badge de desconto
      if (oferta.desconto_pct) {
        const descTxt = `-${oferta.desconto_pct}% OFF`;
        ctx.font = "700 28px monospace";
        const wDesc = ctx.measureText(descTxt).width + 64;
        ctx.fillStyle = escuro ? "#13251a" : "#e7f5ec";
        ctx.beginPath();
        ctx.roundRect(margem + wLoja + 20, badgeY, wDesc, 62, 31);
        ctx.fill();
        ctx.fillStyle = escuro ? "#4ade80" : "#15803d";
        ctx.fillText(descTxt, margem + wLoja + 52, badgeY + 41);
      }

      // Foto do produto (fundo branco, inteira, centralizada)
      const fotoY = cardY + 250;
      const fotoH = 560;
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = escuro ? "#262b33" : "#e3e6eb";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(margem, fotoY, larguraUtil, fotoH, 32);
      ctx.fill();
      ctx.stroke();
      ctx.clip();
      if (imgFoto && imgFoto.naturalWidth > 0) {
        const pad = 28;
        const escala = Math.min(
          (larguraUtil - pad * 2) / imgFoto.naturalWidth,
          (fotoH - pad * 2) / imgFoto.naturalHeight
        );
        const w = imgFoto.naturalWidth * escala;
        const h = imgFoto.naturalHeight * escala;
        ctx.drawImage(imgFoto, margem + (larguraUtil - w) / 2, fotoY + (fotoH - h) / 2, w, h);
      } else {
        ctx.fillStyle = "#9aa1ad";
        ctx.font = "600 30px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(imgFoto === null && carregandoFoto ? "Carregando foto..." : "Oferta sem foto", W / 2, fotoY + fotoH / 2);
        ctx.textAlign = "left";
      }
      ctx.restore();

      // Titulo do produto (ate 3 linhas)
      ctx.fillStyle = escuro ? "#eceef2" : "#0f1419";
      ctx.font = "700 52px sans-serif";
      const todas = quebrarLinhas(ctx, oferta.titulo, larguraUtil);
      const linhas = todas.slice(0, 3);
      if (todas.length > 3) linhas[2] = `${linhas[2].replace(/[\s,.;:-]+$/, "")}...`;
      const tituloY = fotoY + fotoH + 85;
      linhas.forEach((l, idx) => {
        ctx.fillText(l, margem, tituloY + idx * 66);
      });

      // Preco antigo riscado
      const precoBaseY = tituloY + linhas.length * 66 + 40;
      if (oferta.preco_antigo && oferta.preco_antigo > oferta.preco) {
        const antigoTxt = `De ${brl(oferta.preco_antigo)}`;
        ctx.fillStyle = escuro ? "#858c98" : "#6b7280";
        ctx.font = "500 40px monospace";
        ctx.fillText(antigoTxt, margem, precoBaseY);
        const wAntigo = ctx.measureText(antigoTxt).width;
        ctx.strokeStyle = escuro ? "#858c98" : "#6b7280";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(margem, precoBaseY - 13);
        ctx.lineTo(margem + wAntigo, precoBaseY - 13);
        ctx.stroke();
      }

      // Preco novo gigante
      ctx.fillStyle = escuro ? "#4ade80" : "#15803d";
      ctx.font = "800 116px sans-serif";
      ctx.fillText(oferta.preco > 0 ? brl(oferta.preco) : "VER PRECO", margem, precoBaseY + 125);

      // Cupom em destaque
      if (oferta.cupom) {
        const cupomY = precoBaseY + 165;
        ctx.fillStyle = escuro ? "#1b1f25" : "#eef0f3";
        ctx.strokeStyle = escuro ? "#363c46" : "#cdd2da";
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.roundRect(margem, cupomY, larguraUtil, 118, 26);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = escuro ? "#858c98" : "#6b7280";
        ctx.font = "600 24px monospace";
        ctx.fillText("USE O CUPOM", margem + 40, cupomY + 44);

        ctx.fillStyle = escuro ? "#eceef2" : "#0f1419";
        ctx.font = "700 46px monospace";
        ctx.fillText(oferta.cupom, margem + 40, cupomY + 96);
      }

      // CTA rodape do card
      ctx.fillStyle = escuro ? "#eceef2" : "#1b1f26";
      ctx.beginPath();
      ctx.roundRect(margem, cardY + cardH - 140, larguraUtil, 96, 24);
      ctx.fill();
      ctx.fillStyle = escuro ? "#0d0f12" : "#ffffff";
      ctx.font = "700 34px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("LINK NO GRUPO OU NA BIO", W / 2, cardY + cardH - 80);
      ctx.textAlign = "left";

      // Rodape fora do card
      ctx.fillStyle = escuro ? "#858c98" : "#6b7280";
      ctx.font = "500 28px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`Oferta verificada · ${arroba}`, W / 2, H - 50);
      ctx.textAlign = "left";
    };

    let cancelado = false;
    let carregandoFoto = true;
    const carregar = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    // Desenha ja (com "carregando foto") e de novo quando a logo e a foto chegarem
    desenhar(null, null);
    Promise.all([carregar(logoInicial), carregar(`/api/ofertas/${encodeURIComponent(oferta.id)}/foto`)]).then(
      ([imgLogo, imgFoto]) => {
        if (cancelado) return;
        carregandoFoto = false;
        setFotoOk(Boolean(imgFoto));
        desenhar(imgLogo, imgFoto);
      }
    );
    return () => {
      cancelado = true;
    };
  }, [oferta, escuro, arroba, logoInicial]);

  function baixarPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `story-${oferta.id}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={onClose}>
      <div
        className="caixa hachura grid w-full max-w-3xl grid-cols-1 gap-6 p-6 md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center md:col-span-6">
          <canvas
            ref={canvasRef}
            className="max-h-[460px] w-auto rounded-[16px] border border-linha shadow-[var(--sombra-alta)]"
          />
        </div>

        <div className="flex flex-col justify-between md:col-span-6">
          <div>
            <div className="flex items-center justify-between">
              <p className="sobrelinha">CARD 9:16 · STORIES & STATUS</p>
              <button
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 place-items-center rounded-lg border border-linha text-tinta-3 hover:text-tinta"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-tinta">
              Criativo pronto sem abrir o Canva.
            </h2>
            <p className="mt-1 text-sm text-tinta-2">
              Exporta em 1080×1920px com a foto do produto, sua logo e seu @ configurados em Marcas e Tags.
            </p>
            {fotoOk === false && (
              <p className="mt-2 text-xs font-semibold text-erro">
                Não achei a foto desse produto nem na página da loja.
              </p>
            )}

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-tinta-3">
                  Seu @ no card
                </label>
                <input
                  type="text"
                  value={arroba}
                  onChange={(e) => setArroba(e.target.value)}
                  className="campo font-mono text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-tinta-3">
                  Tema do card
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEscuro(true)}
                    className={`h-10 rounded-[10px] border text-xs font-semibold ${
                      escuro
                        ? "border-acao bg-acao text-acao-texto"
                        : "border-linha bg-superficie text-tinta-2"
                    }`}
                  >
                    Escuro
                  </button>
                  <button
                    type="button"
                    onClick={() => setEscuro(false)}
                    className={`h-10 rounded-[10px] border text-xs font-semibold ${
                      !escuro
                        ? "border-acao bg-acao text-acao-texto"
                        : "border-linha bg-superficie text-tinta-2"
                    }`}
                  >
                    Claro
                  </button>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={baixarPng}
            disabled={fotoOk === null}
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-acao px-4 text-sm font-semibold text-acao-texto hover:bg-acao-forte disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>Baixar PNG 9:16 (1080×1920)</span>
          </button>
        </div>
      </div>
    </div>
  );
}