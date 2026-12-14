import { NextResponse } from "next/server";
import { lerIdentidade, salvarIdentidade } from "@/lib/identidade";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(lerIdentidade());
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    nome?: string;
    cor?: string;
    cor_destaque?: string;
    mascote_base64?: string;
    remover_mascote?: boolean;
    restaurar?: boolean;
  };
  try {
    const id = await salvarIdentidade({
      nome: body.nome,
      cor: body.cor,
      corDestaque: body.cor_destaque,
      mascoteBase64: body.mascote_base64,
      removerMascote: body.remover_mascote === true,
      restaurar: body.restaurar === true,
    });
    return NextResponse.json({ ok: true, identidade: id });
  } catch (e) {
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : "Não consegui salvar." }, { status: 400 });
  }
}
