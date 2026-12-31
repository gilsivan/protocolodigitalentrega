/**
 * Monta a URL do embed do Google Maps e a chave que força o iframe
 * a remontar quando a rota exibida muda.
 *
 * Sem a chave, trocar de rota no seletor da Operação só mudava o
 * atributo src do mesmo iframe e o mapa podia continuar mostrando
 * a rota anterior na tela do usuário. Com key nova, o navegador
 * cria um iframe novo e carrega a rota selecionada.
 */

export interface MapaPontos {
  /** Posição do motorista, "lat,lng": ponto A. */
  origem?: string | null;
  /** Endereço do cliente: ponto B. */
  destino?: string | null;
  /** Pino único quando não há origem nem destino. */
  consulta?: string | null;
}

export function montarSrcMapa({ origem, destino, consulta }: MapaPontos): string | null {
  if (origem && destino) {
    return `https://www.google.com/maps?saddr=${encodeURIComponent(origem)}&daddr=${encodeURIComponent(destino)}&output=embed`;
  }
  const pino = destino || origem || consulta;
  return pino ? `https://www.google.com/maps?q=${encodeURIComponent(pino)}&output=embed` : null;
}

/**
 * Identidade da exibição do mapa: muda quando muda a entrega
 * selecionada ou qualquer ponto, mesmo com o mesmo motorista e a
 * mesma posição nas duas rotas.
 */
export function chaveMapa(identidade: string | null | undefined, pontos: MapaPontos): string {
  return [identidade ?? "", pontos.origem ?? "", pontos.destino ?? "", pontos.consulta ?? ""].join("|");
}
