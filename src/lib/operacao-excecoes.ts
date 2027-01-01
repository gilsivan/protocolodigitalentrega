import { limitesDiaSaoPaulo } from "./entregas-hoje";

export interface EntregaOperacao {
  id: string;
  status: string;
  motorista_id?: string | null;
  data_prevista?: string | null;
  entregue_at?: string | null;
  gps_atualizado_em?: string | null;
  created_at?: string | null;
}

export type MotivoExcecao = "contestada" | "atrasada" | "sem_motorista" | "gps_antigo";

export interface ExcecaoOperacao<T extends EntregaOperacao> {
  entrega: T;
  motivos: MotivoExcecao[];
  prioridade: number;
}

export const ROTULO_EXCECAO: Record<MotivoExcecao, string> = {
  contestada: "Contestada",
  atrasada: "Atrasada",
  sem_motorista: "Sem motorista",
  gps_antigo: "GPS sem atualização",
};

const STATUS_ABERTOS = new Set(["pendente", "motorista_atribuido", "em_preparacao", "em_rota"]);
const STATUS_AGUARDANDO_SAIDA = new Set(["pendente", "motorista_atribuido", "em_preparacao"]);
const GPS_ANTIGO_MS = 10 * 60_000;

function inicioDoDiaLocal(data: Date): number {
  const copia = new Date(data);
  copia.setHours(0, 0, 0, 0);
  return copia.getTime();
}

function estaAtrasada(entrega: EntregaOperacao, agora: Date): boolean {
  if (!STATUS_ABERTOS.has(entrega.status) || !entrega.data_prevista) return false;

  // data_prevista normalmente é uma data sem hora. Nesse caso, só vence
  // depois que o dia previsto termina; não marca atraso à meia-noite.
  if (/^\d{4}-\d{2}-\d{2}$/.test(entrega.data_prevista)) {
    const [ano, mes, dia] = entrega.data_prevista.split("-").map(Number);
    const prevista = new Date(ano, mes - 1, dia).getTime();
    return prevista < inicioDoDiaLocal(agora);
  }

  const prevista = new Date(entrega.data_prevista).getTime();
  return Number.isFinite(prevista) && prevista < agora.getTime();
}

function gpsEstaAntigo(entrega: EntregaOperacao, agora: Date): boolean {
  if (entrega.status !== "em_rota") return false;
  if (!entrega.gps_atualizado_em) return true;
  const atualizado = new Date(entrega.gps_atualizado_em).getTime();
  return !Number.isFinite(atualizado) || agora.getTime() - atualizado > GPS_ANTIGO_MS;
}

export function motivosDeExcecao(entrega: EntregaOperacao, agora = new Date()): MotivoExcecao[] {
  const motivos: MotivoExcecao[] = [];
  if (entrega.status === "contestada") motivos.push("contestada");
  if (estaAtrasada(entrega, agora)) motivos.push("atrasada");
  if (STATUS_AGUARDANDO_SAIDA.has(entrega.status) && !entrega.motorista_id) {
    motivos.push("sem_motorista");
  }
  if (gpsEstaAntigo(entrega, agora)) motivos.push("gps_antigo");
  return motivos;
}

const PRIORIDADE: Record<MotivoExcecao, number> = {
  contestada: 0,
  atrasada: 1,
  sem_motorista: 2,
  gps_antigo: 3,
};

export function listarExcecoes<T extends EntregaOperacao>(
  entregas: readonly T[],
  agora = new Date(),
): ExcecaoOperacao<T>[] {
  return entregas
    .map((entrega) => {
      const motivos = motivosDeExcecao(entrega, agora);
      return {
        entrega,
        motivos,
        prioridade: motivos.length ? Math.min(...motivos.map((m) => PRIORIDADE[m])) : 99,
      };
    })
    .filter((item) => item.motivos.length > 0)
    .sort((a, b) => {
      if (a.prioridade !== b.prioridade) return a.prioridade - b.prioridade;
      const dataA = a.entrega.data_prevista ?? a.entrega.created_at ?? "";
      const dataB = b.entrega.data_prevista ?? b.entrega.created_at ?? "";
      return dataA.localeCompare(dataB);
    });
}

export function resumoOperacao<T extends EntregaOperacao>(
  entregas: readonly T[],
  agora = new Date(),
) {
  const { inicio, fim } = limitesDiaSaoPaulo(agora);
  const inicioHoje = inicio.getTime();
  const fimHoje = fim.getTime();
  const excecoes = listarExcecoes(entregas, agora);

  return {
    emRota: entregas.filter((e) => e.status === "em_rota").length,
    aguardandoSaida: entregas.filter((e) => STATUS_AGUARDANDO_SAIDA.has(e.status)).length,
    entreguesHoje: entregas.filter((e) => {
      if (!["entregue", "confirmada"].includes(e.status) || !e.entregue_at) return false;
      const entregue = new Date(e.entregue_at).getTime();
      return entregue >= inicioHoje && entregue < fimHoje;
    }).length,
    excecoes,
  };
}
