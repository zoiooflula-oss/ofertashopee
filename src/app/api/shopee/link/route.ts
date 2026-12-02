import { NextResponse } from "next/server";
import { converterLinkShopee } from "@/lib/shopee-ofertas";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { url?: string };
  const url = String(body.url || "").trim().slice(0, 2000);
  if (!url) return NextResponse.json({ erro: "Cole um link da Shopee." }, { status: 400 });
  const r = await converterLinkShopee(url);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
