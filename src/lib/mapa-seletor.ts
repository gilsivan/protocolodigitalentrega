/**
 * Busca do seletor de rotas do mapa da operação.
 *
 * Filtra as entregas em rota por motorista, loja, cliente, pedido,
 * protocolo ou destino, sem diferenciar acento nem caixa. Várias
 * palavras na busca precisam todas combinar (E entre os termos).
 */
export interface RotaBuscavel {
  cliente_nome?: string | null;
  numero_pedido?: string | number | null;
  protocolo?: string | null;
  endereco?: string | null;
  cidade?: string | null;
  estado?: string | null;
  lojas?: { nome_fantasia: string | null } | null;
  motoristas?: { nome: string | null } | null;
}

export function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function rotaCombinaBusca(rota: RotaBuscavel, busca: string): boolean {
  const termos = normalizarTexto(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return true;
  const texto = normalizarTexto(
    [
      rota.motoristas?.nome,
      rota.lojas?.nome_fantasia,
      rota.cliente_nome,
      rota.numero_pedido != null ? String(rota.numero_pedido) : null,
      rota.protocolo,
      rota.endereco,
      rota.cidade,
      rota.estado,
    ]
      .filter(Boolean)
      .join(" "),
  );
  return termos.every((termo) => texto.includes(termo));
}

export function filtrarRotas<T extends RotaBuscavel>(rotas: T[], busca: string): T[] {
  if (!busca.trim()) return rotas;
  return rotas.filter((rota) => rotaCombinaBusca(rota, busca));
}
