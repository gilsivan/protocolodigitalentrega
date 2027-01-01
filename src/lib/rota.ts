export interface EntregaRota {
  id: string;
  status: string;
  ordem_rota?: number | null;
  created_at?: string | null;
}

export const STATUS_ANTES_DA_ROTA = ["pendente", "motorista_atribuido", "em_preparacao"] as const;

/** Entregas que aparecem para montar/iniciar a rota e as já em rota. */
export const STATUS_DA_ROTA = [...STATUS_ANTES_DA_ROTA, "em_rota"] as const;

export function entregasParaRota<T extends EntregaRota>(entregas: readonly T[]): T[] {
  return entregas.filter((e) => (STATUS_DA_ROTA as readonly string[]).includes(e.status));
}

export function ordenarPorRota<T extends EntregaRota>(entregas: readonly T[]): T[] {
  return [...entregas].sort((a, b) => {
    const oa = a.ordem_rota ?? Number.MAX_SAFE_INTEGER;
    const ob = b.ordem_rota ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""));
  });
}

export function moverNaRota<T extends EntregaRota>(entregas: readonly T[], id: string, direcao: -1 | 1): T[] {
  const lista = ordenarPorRota(entregas);
  const i = lista.findIndex((e) => e.id === id);
  const j = i + direcao;
  if (i < 0 || j < 0 || j >= lista.length) return lista;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  return lista.map((e, idx) => ({ ...e, ordem_rota: idx + 1 }));
}

export function atribuirOrdens<T extends EntregaRota>(entregas: readonly T[]): T[] {
  return entregas.map((e, idx) => ({ ...e, ordem_rota: idx + 1 }));
}

export function proximaDaRota<T extends EntregaRota>(entregas: readonly T[], atualId?: string): T | null {
  const emRota = ordenarPorRota(entregas.filter((e) => e.status === "em_rota" && e.id !== atualId));
  return emRota[0] ?? null;
}

export function posicaoNaRota(entregas: readonly EntregaRota[], id: string): { parada: number; total: number; antes: number } | null {
  const emRota = ordenarPorRota(entregas.filter((e) => e.status === "em_rota"));
  const i = emRota.findIndex((e) => e.id === id);
  if (i < 0) return null;
  return { parada: i + 1, total: emRota.length, antes: i };
}
