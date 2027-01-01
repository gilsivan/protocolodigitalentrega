export type EstadoEnvio = "idle" | "preparando" | "enviando" | "salva" | "salva-local" | "erro";

/** Assinatura desenhada só trava a conclusão até salvar no sistema ou no aparelho. */
export function assinaturaEstaSalva(estado: EstadoEnvio): boolean {
  return estado === "salva" || estado === "salva-local";
}

export function assinaturaPendente(
  desenhado: boolean,
  estado: EstadoEnvio,
  dispensada: boolean,
): boolean {
  return desenhado && !assinaturaEstaSalva(estado) && !dispensada;
}
