import { getDb } from "@/lib/db";
import { fotoDaOferta } from "@/lib/foto-oferta";

export const dynamic = "force-dynamic";

/**
 * Foto do produto servida pelo proprio painel (JPEG). O Story desenha num canvas e, com a foto
 * vinda de outro site, o navegador nao deixaria baixar o PNG. Sem foto salva, busca na pagina.
 */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const oferta = getDb()
    .prepare("SELECT id, imagem_url, url_original, url_afiliado FROM ofertas WHERE id = ?")
    .get(id) as { id: string; imagem_url: string; url_original: string; url_afiliado: string } | undefined;
  if (!oferta) return Response.json({ erro: "Oferta nao encontrada." }, { status: 404 });
  const foto = await fotoDaOferta(oferta);
  if (!foto) return Response.json({ erro: "Essa oferta nao tem foto." }, { status: 404 });
  return new Response(new Uint8Array(foto.jpeg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=600" },
  });
}
