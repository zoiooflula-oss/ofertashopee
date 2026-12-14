"use client";
/* eslint-disable @next/next/no-img-element */
import { useIdentidade } from "@/components/identidade";

interface AvatarLogoProps {
  size?: number;
  className?: string;
  /** Mantido por compatibilidade; o mascote e o mesmo em todos os estados. */
  mood?: "idle" | "happy" | "working";
}

/**
 * Mascote do sistema. Padrao: a coruja de chapeu trabalhando no notebook (animada); tamanhos
 * pequenos mostram so o rosto. Quem instalou pode trocar em Personalizar (fica em dados/).
 */
export function AvatarLogo({ size = 36, className = "" }: AvatarLogoProps) {
  const { mascote, nome } = useIdentidade();
  const inteira = size >= 120;
  const src = mascote || (inteira ? "/marca/coruja.webp" : "/marca/coruja-rosto.webp");
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden bg-white ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(8, Math.round(size * 0.26)),
        boxShadow: "0 0 0 1px rgba(20, 26, 46, 0.08)",
      }}
    >
      <img
        src={src}
        alt={`Mascote do ${nome}`}
        width={size}
        height={size}
        draggable={false}
        className={`block h-full w-full ${mascote ? "object-contain" : "object-cover"}`}
      />
    </span>
  );
}
