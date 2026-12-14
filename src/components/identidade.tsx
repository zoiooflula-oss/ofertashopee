"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Identidade escolhida em Personalizar (nome e mascote), disponivel em qualquer tela. */
export interface IdentidadeCliente {
  nome: string;
  mascote: string;
  cor: string;
  corDestaque: string;
}

const Contexto = createContext<IdentidadeCliente>({
  nome: "OD Oferta",
  mascote: "",
  cor: "#22366a",
  corDestaque: "#d9722b",
});

export function IdentidadeProvider({ valor, children }: { valor: IdentidadeCliente; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useIdentidade(): IdentidadeCliente {
  return useContext(Contexto);
}

/** Nome do sistema como texto (para usar dentro de frases). */
export function NomeSistema() {
  return <>{useIdentidade().nome}</>;
}
