import sharp from "sharp";
import { getDb } from "./db";
import { fetchSeguro } from "./rede-segura";
import { extrairMetadadosUrl } from "./scraper-og";

/**
 * Regra do OD Oferta: NENHUMA oferta sai sem foto.
 * Antes de qualquer envio, baixa a foto do produto aqui no painel (e converte para JPEG, que o
 * WhatsApp e o Telegram aceitam sempre). Sem foto salva ou com foto quebrada, tenta achar a foto
 * na pagina do produto. Se mesmo assim nao tiver foto, a oferta nao e enviada.
 */

export const MOTIVO_SEM_FOTO = "Oferta sem foto do produto: não foi enviada (toda oferta precisa de foto).";

export interface FotoOferta {
  /** JPEG pronto para mandar (ate 1280px). */
  jpeg: Buffer;
  /** Endereco publico da foto (para quem so aceita link: Evolution, Buffer, webhook). */
  url: string;
}

const cache = new Map<string, { em: number; foto: FotoOferta | null }>();
const CACHE_MS = 10 * 60_000;

async function baixarFoto(url: string): Promise<Buffer | null> {
  if (!/^https?:\/\//i.test(url || "")) return null;
  try {
    const res = await fetchSeguro(url, {
      signal: AbortSignal.timeout(15_000),
      headers: {
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      },
    });
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length < 500 || bytes.length > 20 * 1024 * 1024) return null;
    // Converte qualquer formato (webp, avif, png...) para JPEG. Se nao for imagem, o sharp recusa.
    const img = sharp(bytes, { limitInputPixels: 60_000_000 }).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height || meta.width < 80 || meta.height < 80) return null;
    return await img
      .flatten({ background: "#ffffff" })
      .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}

/** Foto pronta da oferta, ou null se nao existir foto de jeito nenhum. Guarda por 10 min. */
export async function fotoDaOferta(oferta: {
  id: string;
  imagem_url?: string | null;
  url_original?: string | null;
  url_afiliado?: string | null;
}): Promise<FotoOferta | null> {
  const salvo = cache.get(oferta.id);
  // Achou: guarda 10 min. Nao achou: tenta de novo depois de 2 min (pode ter sido a internet).
  if (salvo && Date.now() - salvo.em < (salvo.foto ? CACHE_MS : 2 * 60_000)) return salvo.foto;

  let foto: FotoOferta | null = null;
  const atual = String(oferta.imagem_url || "").trim();
  const jpeg = await baixarFoto(atual);
  if (jpeg) {
    foto = { jpeg, url: atual };
  } else {
    // Sem foto (ou foto quebrada): procura na pagina do produto
    for (const pagina of [oferta.url_original, oferta.url_afiliado]) {
      if (!pagina) continue;
      const meta = await extrairMetadadosUrl(pagina).catch(() => null);
      if (!meta?.imagemUrl || meta.imagemUrl === atual) continue;
      const achada = await baixarFoto(meta.imagemUrl);
      if (achada) {
        foto = { jpeg: achada, url: meta.imagemUrl };
        try {
          getDb().prepare("UPDATE ofertas SET imagem_url = ? WHERE id = ?").run(meta.imagemUrl, oferta.id);
        } catch {
          /* segue com a foto mesmo sem salvar */
        }
        break;
      }
    }
  }

  if (cache.size > 200) cache.clear();
  cache.set(oferta.id, { em: Date.now(), foto });
  return foto;
}
