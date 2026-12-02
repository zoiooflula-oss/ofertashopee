import { NextResponse } from "next/server";
import { NICHOS } from "@/lib/nichos";
import { statusShopeeApi } from "@/lib/shopee-api";
import {
  lerConfigColeta,
  lerEstadoColeta,
  rodarColetaShopee,
  salvarConfigColeta,
  type ConfigColetaShopee,
} from "@/lib/shopee-ofertas";

export const dynamic = "force-dynamic";

function resposta() {
  const estado = lerEstadoColeta();
  return {
    config: lerConfigColeta(),
    estado: { ultima: estado.ultima, ultima_novas: estado.ultima_novas, ultimo_erro: estado.ultimo_erro, total: estado.total },
    api: statusShopeeApi().configurado,
    nichos: NICHOS.map((n) => ({ id: n.id, nome: n.nome })),
  };
}

export async function GET() {
  return NextResponse.json(resposta());
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<ConfigColetaShopee>;
  salvarConfigColeta(body);
  return NextResponse.json(resposta());
}

/** Roda uma coleta agora (ignora o intervalo e o liga/desliga). */
export async function POST() {
  const r = await rodarColetaShopee({ forcar: true });
  return NextResponse.json({ resultado: r, ...resposta() });
}
