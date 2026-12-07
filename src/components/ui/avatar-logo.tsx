/* eslint-disable @next/next/no-img-element */

interface AvatarLogoProps {
  size?: number;
  className?: string;
  /** Mantido por compatibilidade; a coruja e a mesma em todos os estados. */
  mood?: "idle" | "happy" | "working";
}

/**
 * Mascote do OD Oferta: a coruja de chapeu trabalhando no notebook (animada).
 * Tamanhos pequenos mostram so o rosto; a partir de 120px mostra a cena inteira.
 */
export function AvatarLogo({ size = 36, className = "" }: AvatarLogoProps) {
  const inteira = size >= 120;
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
        src={inteira ? "/marca/coruja.webp" : "/marca/coruja-rosto.webp"}
        alt="Coruja do OD Oferta"
        width={size}
        height={size}
        draggable={false}
        className="block h-full w-full object-cover"
      />
    </span>
  );
}
