import { NextResponse } from "next/server";
import { relatorioComissoes } from "@/lib/shopee-ofertas";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const dias = Number(new URL(req.url).searchParams.get("dias")) || 30;
  try {
    return NextResponse.json(await relatorioComissoes(dias));
  } catch (e) {
    return NextResponse.json({ erro: e instanceof Error ? e.message : "Falha no relatório." }, { status: 502 });
  }
}
