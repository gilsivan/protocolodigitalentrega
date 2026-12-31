export interface EntregaRecente {
  id: string;
  status: string;
}

/**
 * Entregas recentes da Operação: quem está em rota vem primeiro, na
 * ordem em que já estava, para o botão "Ver no mapa" ficar visível
 * sem rolar a lista. As demais mantêm a ordem recente original.
 */
export function ordenarRecentesOperacao<T extends EntregaRecente>(entregas: readonly T[]): T[] {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  const demais = entregas.filter((e) => e.status !== "em_rota");
  return [...emRota, ...demais];
}

/**
 * Rota exibida no mapa: a escolhida nas recentes enquanto ela
 * estiver em rota. Sem escolha, ou se ela saiu de rota, cai para a
 * primeira em rota. Sem rota ativa, null.
 */
export function selecionarRotaMapa<T extends EntregaRecente>(
  entregas: readonly T[],
  selecionadaId: string | null,
): T | null {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  return emRota.find((e) => e.id === selecionadaId) ?? emRota[0] ?? null;
}
