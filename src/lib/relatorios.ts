export interface EntregaRelatorio {
  id: string;
  protocolo: string;
  numero_pedido: string | number;
  cliente_nome: string;
  status: string;
  created_at: string;
  entregue_at: string | null;
  data_prevista: string | null;
  tempo_conclusao_segundos: number | null;
  motorista_id: string | null;
  loja_id: string;
  lojas?: { nome_fantasia: string } | null;
  motoristas?: { nome: string } | null;
}

export type PeriodoRelatorio = "hoje" | "7d" | "30d" | "tudo";

export function filtrarPeriodo<T extends { created_at: string }>(lista: readonly T[], periodo: PeriodoRelatorio, agora = new Date()): T[] {
  if (periodo === "tudo") return [...lista];
  const inicio = new Date(agora);
  inicio.setHours(0, 0, 0, 0);
  if (periodo === "7d") inicio.setDate(inicio.getDate() - 6);
  if (periodo === "30d") inicio.setDate(inicio.getDate() - 29);
  return lista.filter((e) => new Date(e.created_at).getTime() >= inicio.getTime());
}

function diaLocal(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type Prazo = "no-prazo" | "atrasada" | "sem-prazo" | "em-aberto";
export function classificarPrazo(e: EntregaRelatorio, hoje = new Date()): Prazo {
  if (!e.data_prevista) return "sem-prazo";
  if (e.entregue_at) return diaLocal(e.entregue_at) <= e.data_prevista ? "no-prazo" : "atrasada";
  if (["cancelada", "contestada"].includes(e.status)) return "sem-prazo";
  return diaLocal(hoje.toISOString()) > e.data_prevista ? "atrasada" : "em-aberto";
}

export function resumoRelatorio(lista: readonly EntregaRelatorio[], ocorrencias: number, hoje = new Date()) {
  const entregues = lista.filter((e) => ["entregue", "confirmada"].includes(e.status));
  const confirmadas = lista.filter((e) => e.status === "confirmada");
  const prazos = lista.map((e) => classificarPrazo(e, hoje));
  const comTempo = lista.filter((e) => e.tempo_conclusao_segundos);
  return {
    total: lista.length,
    entregues: entregues.length,
    confirmadas: confirmadas.length,
    contestadas: lista.filter((e) => e.status === "contestada").length,
    pendentes: lista.filter((e) => ["pendente", "motorista_atribuido", "em_preparacao"].includes(e.status)).length,
    emRota: lista.filter((e) => e.status === "em_rota").length,
    noPrazo: prazos.filter((p) => p === "no-prazo").length,
    atrasadas: prazos.filter((p) => p === "atrasada").length,
    semPrazo: prazos.filter((p) => p === "sem-prazo").length,
    taxaConfirmacao: entregues.length ? Math.round((confirmadas.length / entregues.length) * 100) : 0,
    tempoMedioSegundos: comTempo.length
      ? Math.round(comTempo.reduce((s, e) => s + (e.tempo_conclusao_segundos ?? 0), 0) / comTempo.length)
      : 0,
    ocorrencias,
  };
}

export function filtrarPeriodoAnterior<T extends { created_at: string }>(
  lista: readonly T[],
  periodo: PeriodoRelatorio,
  agora = new Date(),
): T[] | null {
  if (periodo === "tudo") return null;
  const dias = periodo === "hoje" ? 1 : periodo === "7d" ? 7 : 30;
  const inicioAtual = new Date(agora);
  inicioAtual.setHours(0, 0, 0, 0);
  inicioAtual.setDate(inicioAtual.getDate() - (dias - 1));
  const inicioAnterior = new Date(inicioAtual);
  inicioAnterior.setDate(inicioAnterior.getDate() - dias);
  return lista.filter((e) => {
    const criada = new Date(e.created_at).getTime();
    return criada >= inicioAnterior.getTime() && criada < inicioAtual.getTime();
  });
}

export interface ComparacaoMetrica {
  diferenca: number;
  percentual: number | null;
  rotulo: string;
}

export function compararMetrica(atual: number, anterior: number | null | undefined): ComparacaoMetrica | null {
  if (anterior == null) return null;
  const diferenca = atual - anterior;
  const percentual = anterior === 0 ? null : Math.round((diferenca / anterior) * 100);
  const sinal = diferenca > 0 ? "+" : "";
  return {
    diferenca,
    percentual,
    rotulo: diferenca === 0
      ? "igual ao período anterior"
      : `${sinal}${diferenca}${percentual == null ? "" : ` (${sinal}${percentual}%)`} vs. período anterior`,
  };
}

export interface LinhaGrupo { id: string | null; nome: string; total: number; entregues: number; atrasadas: number; tempoMedioSegundos: number }
export function agrupar(lista: readonly EntregaRelatorio[], chave: "motorista" | "loja", hoje = new Date()): LinhaGrupo[] {
  const mapa = new Map<string, { id: string | null; nome: string; itens: EntregaRelatorio[] }>();
  for (const e of lista) {
    const id = chave === "motorista" ? e.motorista_id : e.loja_id;
    const nome = chave === "motorista" ? e.motoristas?.nome ?? "Sem motorista" : e.lojas?.nome_fantasia ?? "Loja sem nome";
    const chaveMapa = id ?? "__sem__";
    const grupo = mapa.get(chaveMapa) ?? { id, nome, itens: [] };
    grupo.itens.push(e);
    mapa.set(chaveMapa, grupo);
  }
  return [...mapa.values()]
    .map(({ id, nome, itens }) => {
      const comTempo = itens.filter((e) => e.tempo_conclusao_segundos);
      return {
        id,
        nome,
        total: itens.length,
        entregues: itens.filter((e) => ["entregue", "confirmada"].includes(e.status)).length,
        atrasadas: itens.filter((e) => classificarPrazo(e, hoje) === "atrasada").length,
        tempoMedioSegundos: comTempo.length ? Math.round(comTempo.reduce((s, e) => s + (e.tempo_conclusao_segundos ?? 0), 0) / comTempo.length) : 0,
      };
    })
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}

function celulaCsv(v: string | number | null | undefined): string {
  const texto = String(v ?? "");
  return /[";\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

export function gerarCsv(lista: readonly EntregaRelatorio[], hoje = new Date()): string {
  const cabecalho = ["Protocolo", "Pedido", "Cliente", "Loja", "Motorista", "Status", "Prazo", "Criada em", "Data prevista", "Entregue em", "Tempo de rota (segundos)"];
  const linhas = lista.map((e) => [
    e.protocolo, e.numero_pedido, e.cliente_nome, e.lojas?.nome_fantasia ?? "", e.motoristas?.nome ?? "",
    e.status, classificarPrazo(e, hoje), new Date(e.created_at).toLocaleString("pt-BR"),
    e.data_prevista ?? "", e.entregue_at ? new Date(e.entregue_at).toLocaleString("pt-BR") : "",
    e.tempo_conclusao_segundos ?? "",
  ].map(celulaCsv).join(";"));
  return `\uFEFF${[cabecalho.join(";"), ...linhas].join("\r\n")}\r\n`;
}
