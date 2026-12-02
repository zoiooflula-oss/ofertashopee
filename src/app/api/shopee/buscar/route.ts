import { NextResponse } from "next/server";
import { buscarProdutos, type ListaPronta, type OrdemBusca } from "@/lib/shopee-ofertas";

export const dynamic = "force-dynamic";

const ORDENS: OrdemBusca[] = ["relevancia", "vendas", "maior_preco", "menor_preco", "comissao"];
const LISTAS: ListaPronta[] = ["mais_vendidos", "maior_comissao"];

export async function GET(req: Request) {
  const u = new URL(req.url);
  const palavra = (u.searchParams.get("q") || "").trim();
  const ordem = u.searchParams.get("ordem") as OrdemBusca | null;
  const lista = u.searchParams.get("lista") as ListaPronta | null;
  if (!palavra && !lista) {
    return NextResponse.json({ erro: "Digite o nome de um produto ou escolha uma lista." }, { status: 400 });
  }
  if (lista === "maior_comissao" && !palavra) {
    return NextResponse.json(
      { erro: "Para ver as maiores comissões, digite também o nome de um produto." },
      { status: 400 }
    );
  }
  try {
    const r = await buscarProdutos({
      palavra,
      ordem: ordem && ORDENS.includes(ordem) ? ordem : "relevancia",
      lista: lista && LISTAS.includes(lista) ? lista : undefined,
      pagina: Number(u.searchParams.get("pagina")) || 1,
      limite: 24,
    });
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "Falha na busca." }, { status: 502 });
  }
}
