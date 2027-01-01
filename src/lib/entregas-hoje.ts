import { STATUS_DA_ROTA } from "./rota";

export const FUSO_PDE = "America/Sao_Paulo";

export interface EntregaDoDia {
  status: string;
  created_at?: string | null;
  entregue_at?: string | null;
  confirmado_at?: string | null;
  contestado_at?: string | null;
}

const formatadorDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO_PDE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const formatadorPartes = new Intl.DateTimeFormat("en-US", {
  timeZone: FUSO_PDE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function instanteValido(valor?: string | null): Date | null {
  if (!valor) return null;
  const data = new Date(valor);
  return Number.isFinite(data.getTime()) ? data : null;
}

/** Chave AAAA-MM-DD do instante no dia civil de São Paulo. */
export function chaveDiaSaoPaulo(valor: Date | string): string | null {
  const data = valor instanceof Date ? valor : instanteValido(valor);
  if (!data || !Number.isFinite(data.getTime())) return null;
  return formatadorDia.format(data);
}

function partesSaoPaulo(data: Date) {
  const partes = Object.fromEntries(
    formatadorPartes.formatToParts(data).map((parte) => [parte.type, Number(parte.value)]),
  );
  return {
    ano: partes.year,
    mes: partes.month,
    dia: partes.day,
    hora: partes.hour,
    minuto: partes.minute,
    segundo: partes.second,
  };
}

function meiaNoiteSaoPauloEmUtc(ano: number, mes: number, dia: number): Date {
  // Começa com a meia-noite como se fosse UTC e corrige pelo deslocamento
  // real do fuso naquele dia. Duas passagens cobrem viradas de horário
  // de verão históricas, sem fixar UTC-3 no código.
  let candidato = Date.UTC(ano, mes - 1, dia);
  for (let i = 0; i < 2; i += 1) {
    const partes = partesSaoPaulo(new Date(candidato));
    const comoUtc = Date.UTC(
      partes.ano,
      partes.mes - 1,
      partes.dia,
      partes.hora,
      partes.minuto,
      partes.segundo,
    );
    candidato += Date.UTC(ano, mes - 1, dia) - comoUtc;
  }
  return new Date(candidato);
}

/** Intervalo [início, fim) do dia de São Paulo, em instantes UTC. */
export function limitesDiaSaoPaulo(agora = new Date()): { inicio: Date; fim: Date } {
  const { ano, mes, dia } = partesSaoPaulo(agora);
  const inicio = meiaNoiteSaoPauloEmUtc(ano, mes, dia);
  const amanha = new Date(Date.UTC(ano, mes - 1, dia + 1));
  const fim = meiaNoiteSaoPauloEmUtc(
    amanha.getUTCFullYear(),
    amanha.getUTCMonth() + 1,
    amanha.getUTCDate(),
  );
  return { inicio, fim };
}

export function ehHojeSaoPaulo(valor?: string | null, agora = new Date()): boolean {
  const chave = valor ? chaveDiaSaoPaulo(valor) : null;
  return chave !== null && chave === chaveDiaSaoPaulo(agora);
}

const CAMPOS_DO_DIA = ["created_at", "entregue_at", "confirmado_at", "contestado_at"] as const;

/**
 * Instante que faz a entrega pertencer a hoje: criação, entrega,
 * confirmação ou contestação de hoje. Assim, uma entrega criada ontem
 * e concluída hoje continua no dia de hoje; concluída ontem vai para
 * o Histórico. Atualizações operacionais, como GPS, não ressuscitam
 * uma entrega antiga nesta lista.
 */
export function instanteRelevanteHoje(
  entrega: EntregaDoDia,
  agora = new Date(),
): string | null {
  const candidatos = CAMPOS_DO_DIA
    .map((campo) => entrega[campo])
    .filter((valor): valor is string => ehHojeSaoPaulo(valor, agora));
  if (candidatos.length === 0) return null;
  return candidatos.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
}

/**
 * Ordem do Movimento de hoje: primeiro o trabalho não concluído, na
 * sequência em rota, atribuída, em preparação e pendente; depois as
 * encerradas. Dentro do mesmo status, o movimento mais recente vem
 * primeiro. Status desconhecido fica no fim, sem esconder trabalho
 * conhecido nem fingir que ele já terminou.
 */
const PRIORIDADE_STATUS_MOVIMENTO: Record<string, number> = {
  em_rota: 0,
  motorista_atribuido: 1,
  em_preparacao: 2,
  pendente: 3,
  entregue: 4,
  confirmada: 5,
  contestada: 6,
  cancelada: 7,
};

export function entregasDeHojeMotorista<T extends EntregaDoDia>(
  entregas: readonly T[],
  agora = new Date(),
): T[] {
  return entregas
    .map((entrega) => ({ entrega, instante: instanteRelevanteHoje(entrega, agora) }))
    .filter((item): item is { entrega: T; instante: string } => item.instante !== null)
    .sort((a, b) => {
      const prioridadeA = PRIORIDADE_STATUS_MOVIMENTO[a.entrega.status] ?? Number.MAX_SAFE_INTEGER;
      const prioridadeB = PRIORIDADE_STATUS_MOVIMENTO[b.entrega.status] ?? Number.MAX_SAFE_INTEGER;
      if (prioridadeA !== prioridadeB) return prioridadeA - prioridadeB;

      const porMovimento = new Date(b.instante).getTime() - new Date(a.instante).getTime();
      if (porMovimento !== 0) return porMovimento;
      const criadaA = instanteValido(a.entrega.created_at)?.getTime() ?? 0;
      const criadaB = instanteValido(b.entrega.created_at)?.getTime() ?? 0;
      return criadaB - criadaA;
    })
    .map((item) => item.entrega);
}

/**
 * Abertas criadas antes de hoje. Elas saem de "Entregas de hoje", mas
 * continuam em Minha rota/Pendentes para o motorista trabalhar nelas.
 */
export function contarAbertasAnteriores(
  entregas: readonly EntregaDoDia[],
  agora = new Date(),
): number {
  const hoje = chaveDiaSaoPaulo(agora);
  if (!hoje) return 0;
  return entregas.filter((entrega) => {
    if (!(STATUS_DA_ROTA as readonly string[]).includes(entrega.status)) return false;
    const criada = entrega.created_at ? chaveDiaSaoPaulo(entrega.created_at) : null;
    return criada !== null && criada < hoje;
  }).length;
}
