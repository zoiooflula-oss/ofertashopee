import fs from "node:fs";
import { arquivoMascote } from "@/lib/identidade";

export const dynamic = "force-dynamic";

/** Mascote escolhido por quem instalou (fica em dados/identidade/). Sem mascote proprio: a coruja. */
export async function GET() {
  const arq = arquivoMascote();
  // Endereco relativo: funciona por localhost, IP da rede ou dominio
  if (!arq) return new Response(null, { status: 302, headers: { Location: "/marca/coruja.webp" } });
  return new Response(new Uint8Array(fs.readFileSync(arq.caminho)), {
    headers: {
      "Content-Type": arq.tipo,
      // O endereco muda a cada troca (?v=arquivo), entao pode guardar bastante
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
