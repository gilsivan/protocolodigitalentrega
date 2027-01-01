export const TAMANHO_PAGINA_ENTREGAS = 25;

export type PeriodoEntregas = "" | "hoje" | "7d" | "30d";
export type OrdemEntregas = "recentes" | "antigas" | "prazo" | "cliente" | "status";

export interface BuscaEntregas {
  q?: string;
  loja?: string;
  motorista?: string;
  status?: string;
  periodo?: PeriodoEntregas;
  ordem?: OrdemEntregas;
  pagina?: number;
  entrega?: string;
}

const PERIODOS = new Set(["", "hoje", "7d", "30d"]);
const ORDENS = new Set(["recentes", "antigas", "prazo", "cliente", "status"]);

export function normalizarBuscaEntregas(search: Record<string, unknown>): BuscaEntregas {
  const texto = (valor: unknown) => typeof valor === "string" && valor.trim() ? valor.trim() : undefined;
  const paginaBruta = Number(search.pagina);
  const periodo = texto(search.periodo);
  const ordem = texto(search.ordem);

  return {
    q: texto(search.q),
    loja: texto(search.loja),
    motorista: texto(search.motorista),
    status: texto(search.status),
    periodo: periodo && PERIODOS.has(periodo) ? periodo as PeriodoEntregas : undefined,
    ordem: ordem && ORDENS.has(ordem) ? ordem as OrdemEntregas : undefined,
    pagina: Number.isInteger(paginaBruta) && paginaBruta > 1 ? paginaBruta : undefined,
    entrega: texto(search.entrega),
  };
}

export function inicioPeriodoEntregas(periodo?: PeriodoEntregas, agora = new Date()): string | null {
  if (!periodo) return null;
  const inicio = new Date(agora);
  inicio.setHours(0, 0, 0, 0);
  if (periodo === "7d") inicio.setDate(inicio.getDate() - 6);
  if (periodo === "30d") inicio.setDate(inicio.getDate() - 29);
  return inicio.toISOString();
}

export function termoBuscaServidor(q?: string): string | null {
  const limpo = q?.replace(/[%_,()*]/g, " ").replace(/\s+/g, " ").trim();
  return limpo || null;
}

export function ordenacaoServidor(ordem: OrdemEntregas = "recentes") {
  switch (ordem) {
    case "antigas":
      return { coluna: "created_at", ascending: true, nullsFirst: false } as const;
    case "prazo":
      return { coluna: "data_prevista", ascending: true, nullsFirst: false } as const;
    case "cliente":
      return { coluna: "cliente_nome", ascending: true, nullsFirst: false } as const;
    case "status":
      return { coluna: "status", ascending: true, nullsFirst: false } as const;
    default:
      return { coluna: "created_at", ascending: false, nullsFirst: false } as const;
  }
}

function diferencaCurta(ms: number): string {
  const minutos = Math.max(0, Math.floor(ms / 60_000));
  if (minutos < 1) return "agora";
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

export function idadeEntrega(createdAt: string, agora = Date.now()): string {
  const criada = new Date(createdAt).getTime();
  if (!Number.isFinite(criada)) return "idade desconhecida";
  const diferenca = diferencaCurta(agora - criada);
  return diferenca === "agora" ? "criada agora" : `há ${diferenca}`;
}

export interface PrazoEntrega {
  rotulo: string;
  atrasada: boolean;
  hoje: boolean;
}

export function prazoEntrega(
  entrega: { status: string; data_prevista?: string | null; entregue_at?: string | null },
  agora = new Date(),
): PrazoEntrega {
  if (!entrega.data_prevista) return { rotulo: "Sem prazo", atrasada: false, hoje: false };

  const [ano, mes, dia] = entrega.data_prevista.slice(0, 10).split("-").map(Number);
  const prevista = new Date(ano, mes - 1, dia);
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);
  const dias = Math.round((prevista.getTime() - hoje.getTime()) / 86_400_000);
  const data = prevista.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const aberta = !["entregue", "confirmada", "cancelada", "contestada"].includes(entrega.status);

  if (aberta && dias < 0) {
    return {
      rotulo: `Atrasada ${Math.abs(dias) === 1 ? "1 dia" : `${Math.abs(dias)} dias`} · ${data}`,
      atrasada: true,
      hoje: false,
    };
  }
  if (dias === 0) return { rotulo: `Vence hoje · ${data}`, atrasada: false, hoje: aberta };
  if (aberta && dias === 1) return { rotulo: `Vence amanhã · ${data}`, atrasada: false, hoje: false };
  return { rotulo: `Prazo ${data}`, atrasada: false, hoje: false };
}

export interface FrescorGps {
  rotulo: string;
  estado: "atual" | "antigo" | "sem-sinal" | "nao-aplicavel";
}

export function frescorGps(
  entrega: { status: string; gps_atualizado_em?: string | null },
  agora = Date.now(),
): FrescorGps {
  if (entrega.status !== "em_rota") return { rotulo: "GPS fora de rota", estado: "nao-aplicavel" };
  if (!entrega.gps_atualizado_em) return { rotulo: "Sem posição", estado: "sem-sinal" };
  const atualizado = new Date(entrega.gps_atualizado_em).getTime();
  if (!Number.isFinite(atualizado)) return { rotulo: "Posição inválida", estado: "sem-sinal" };
  const idadeMs = agora - atualizado;
  return {
    rotulo: `Posição há ${diferencaCurta(idadeMs)}`,
    estado: idadeMs > 10 * 60_000 ? "antigo" : "atual",
  };
}

export const STATUS_CANCELAVEIS_LOTE_LISTA = [
  "pendente",
  "motorista_atribuido",
  "em_preparacao",
  "em_rota",
] as const;
export const STATUS_CANCELAVEIS_LOTE = new Set<string>(STATUS_CANCELAVEIS_LOTE_LISTA);

export const STATUS_ATRIBUIVEIS_LOTE_LISTA = [
  "pendente",
  "motorista_atribuido",
  "em_preparacao",
] as const;
export const STATUS_ATRIBUIVEIS_LOTE = new Set<string>(STATUS_ATRIBUIVEIS_LOTE_LISTA);
