import { NextResponse } from "next/server";
import { inserirOfertaShopee, produtoPorId } from "@/lib/shopee-ofertas";

export const dynamic = "force-dynamic";

/** Manda um produto da Shopee para a fila. Busca os dados de novo na API (nao confia no navegador). */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { itemId?: string | number; origem?: string };
  const itemId = String(body.itemId || "").trim();
  if (!/^\d{3,20}$/.test(itemId)) return NextResponse.json({ erro: "Produto inválido." }, { status: 400 });
  try {
    const p = await produtoPorId(itemId);
    if (!p) return NextResponse.json({ erro: "A Shopee não encontrou esse produto." }, { status: 404 });
    const origem = body.origem === "link" ? "Shopee · link testado" : "Shopee · busca manual";
    const r = inserirOfertaShopee(p, { origem });
    if (!r.ok) return NextResponse.json({ erro: r.motivo, duplicada: r.duplicada || false }, { status: 409 });
    return NextResponse.json({ ok: true, id: r.id });
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "Falha ao adicionar." }, { status: 502 });
  }
}
