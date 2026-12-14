import type { Metadata } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/instrument-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import { IdentidadeProvider } from "@/components/identidade";
import { cssDaIdentidade, lerIdentidade } from "@/lib/identidade";

// Nome, mascote e cores vem do banco (Personalizar): cada pedido le a identidade atual
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const id = lerIdentidade();
  return {
    title: `${id.nome} — Ofertas no automático para seus grupos`,
    description:
      "Garimpe ofertas, limpe textos, troque o link pela sua tag de afiliado, barre repetidas e dispare no Telegram, WhatsApp e vitrine web.",
    ...(id.mascote ? { icons: { icon: id.mascote, apple: id.mascote } } : {}),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const id = lerIdentidade();
  const css = cssDaIdentidade(id);
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <IdentidadeProvider valor={{ nome: id.nome, mascote: id.mascote, cor: id.cor, corDestaque: id.corDestaque }}>
          {children}
        </IdentidadeProvider>
        {/* Depois do CSS do tema, para as cores escolhidas valerem */}
        {css ? <style id="identidade" dangerouslySetInnerHTML={{ __html: css }} /> : null}
      </body>
    </html>
  );
}
