export type StatusJornadaKm = "aberto" | "pendente" | "aprovado" | "pago";
export type FarolKm = "verde" | "amarelo" | "vermelho" | "sem-gps";

export interface PontoGpsKm {
  lat: number;
  lng: number;
  registrado_at: string;
}

export interface JornadaKm {
  id: string;
  motorista_id: string;
  data: string;
  km_inicial: number;
  km_final: number | null;
  foto_inicial_url: string | null;
  foto_final_url: string | null;
  km_declarado: number | null;
  km_gps_estimado: number | null;
  divergencia_km: number | null;
  divergencia_pct: number | null;
  valor_por_km_aplicado: number | null;
  valor_total: number | null;
  status: StatusJornadaKm;
  observacao: string | null;
  abertura_at: string;
  fechamento_at: string | null;
  created_at: string;
  updated_at: string;
  motoristas?: { nome: string } | null;
}

export const KM_JORNADA_SELECT =
  "id, motorista_id, data, km_inicial, km_final, foto_inicial_url, foto_final_url, km_declarado, km_gps_estimado, divergencia_km, divergencia_pct, valor_por_km_aplicado, valor_total, status, observacao, abertura_at, fechamento_at, created_at, updated_at";

/** Jornada atual do motorista: sem R$/km nem total. */
export const KM_JORNADA_MOTORISTA_SELECT =
  "id, motorista_id, data, km_inicial, km_final, foto_inicial_url, foto_final_url, km_declarado, km_gps_estimado, status, observacao, abertura_at, fechamento_at, created_at, updated_at";

/** Histórico do motorista: sem R$/km, sem total e sem fotos. */
export const KM_HISTORICO_MOTORISTA_SELECT =
  "id, data, km_inicial, km_final, km_declarado, km_gps_estimado, status";

export interface JornadaKmHistoricoMotorista {
  id: string;
  data: string;
  km_inicial: number;
  km_final: number | null;
  km_declarado: number | null;
  km_gps_estimado: number | null;
  status: StatusJornadaKm;
}

export function rotuloStatusJornadaKm(status: StatusJornadaKm): string {
  return { aberto: "Aberto", pendente: "Pendente", aprovado: "Aprovado", pago: "Pago" }[status];
}

/** Primeiro dia da janela de 30 dias terminando em hoje (inclusive). */
export function inicioHistoricoKm(hoje: string, dias = 30): string {
  const data = new Date(`${hoje}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() - (dias - 1));
  return data.toISOString().slice(0, 10);
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (graus: number) => (graus * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Soma segmentos plausíveis. Sem pontos suficientes retorna null:
 * ausência de GPS nunca vira 0 km.
 */
export function estimarKmGps(pontos: readonly PontoGpsKm[]): number | null {
  const ordenados = [...pontos]
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180)
    .sort((a, b) => Date.parse(a.registrado_at) - Date.parse(b.registrado_at));
  if (ordenados.length < 2) return null;

  let total = 0;
  let segmentos = 0;
  for (let i = 1; i < ordenados.length; i += 1) {
    const anterior = ordenados[i - 1];
    const atual = ordenados[i];
    const distancia = haversineKm(anterior, atual);
    const segundos = (Date.parse(atual.registrado_at) - Date.parse(anterior.registrado_at)) / 1000;
    if (!Number.isFinite(segundos) || segundos < 0) continue;
    if (distancia < 0.01) continue; // ruído parado, menos de 10 m
    const velocidade = segundos > 0 ? distancia / (segundos / 3600) : Number.POSITIVE_INFINITY;
    if (velocidade > 160) continue; // salto irreal
    if (distancia > 5 && segundos < 300) continue; // teleporte curto
    total += distancia;
    segmentos += 1;
  }
  return segmentos > 0 ? total : null;
}

export function divergenciaKm(declarado: number | null, gps: number | null) {
  if (declarado == null || gps == null || gps <= 0) return { km: null, pct: null };
  const km = declarado - gps;
  return { km, pct: (Math.abs(km) / gps) * 100 };
}

export function farolKm(jornada: Pick<JornadaKm, "km_declarado" | "km_gps_estimado" | "divergencia_pct" | "foto_inicial_url" | "foto_final_url" | "status">): FarolKm {
  if (jornada.status === "aberto") return jornada.km_gps_estimado == null ? "sem-gps" : "verde";
  if (jornada.km_gps_estimado == null || jornada.km_gps_estimado <= 0) return "sem-gps";
  const pct = jornada.divergencia_pct ?? divergenciaKm(jornada.km_declarado, jornada.km_gps_estimado).pct;
  if (pct == null || pct > 30) return "vermelho";
  if (pct > 15) return "amarelo";
  // Foto é opcional no fluxo e não muda o farol sozinha. O admin vê
  // a ausência das fotos no detalhe da jornada.
  return "verde";
}

export function parseKm(valor: string): number | null {
  const normalizado = valor.trim().replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!normalizado) return null;
  const numero = Number(normalizado);
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

export function validarFechamentoKm(inicial: number | null, final: number | null) {
  if (inicial == null) return { ok: false, erro: "Informe o KM inicial do hodômetro.", absurdo: false };
  if (final == null) return { ok: false, erro: "Informe o KM final do hodômetro.", absurdo: false };
  if (final < inicial) return { ok: false, erro: "O KM final não pode ser menor que o KM inicial.", absurdo: false };
  const declarado = final - inicial;
  return {
    ok: true,
    erro: null,
    absurdo: declarado > 600,
    declarado,
  };
}

export function formatarKm(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(Number(valor))) return "Sem dados";
  return `${Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}

export function formatarMoeda(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(Number(valor))) return "Sem valor";
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export interface GrupoFechamentoKm {
  chave: string;
  motoristaId: string;
  motoristaNome: string;
  status: StatusJornadaKm;
  jornadas: JornadaKm[];
  dias: number;
  kmDeclarado: number;
  kmGps: number | null;
  divergenciaKm: number | null;
  divergenciaPct: number | null;
  farol: FarolKm;
  valoresPorKm: number[];
  valorTotal: number | null;
  semGps: number;
}

export function agruparFechamentoKm(jornadas: readonly JornadaKm[]): GrupoFechamentoKm[] {
  const grupos = new Map<string, JornadaKm[]>();
  for (const jornada of jornadas) {
    const chave = `${jornada.motorista_id}:${jornada.status}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), jornada]);
  }
  return [...grupos.entries()].map(([chave, itens]) => {
    const ordenadas = [...itens].sort((a, b) => a.data.localeCompare(b.data));
    const comGps = ordenadas.filter((j) => j.km_gps_estimado != null && j.km_declarado != null);
    const kmDeclarado = ordenadas.reduce((soma, j) => soma + Number(j.km_declarado ?? 0), 0);
    const kmGps = comGps.length ? comGps.reduce((soma, j) => soma + Number(j.km_gps_estimado), 0) : null;
    const declaradoComGps = comGps.reduce((soma, j) => soma + Number(j.km_declarado), 0);
    const divergencia = divergenciaKm(kmGps == null ? null : declaradoComGps, kmGps);
    const semGps = ordenadas.filter((j) => j.status !== "aberto" && j.km_gps_estimado == null).length;
    const farol: FarolKm = semGps > 0
      ? "sem-gps"
      : divergencia.pct == null
        ? "sem-gps"
        : divergencia.pct > 30
          ? "vermelho"
          : divergencia.pct > 15
            ? "amarelo"
            : "verde";
    const valores = [...new Set(ordenadas.map((j) => j.valor_por_km_aplicado).filter((v): v is number => v != null).map(Number))];
    const totais = ordenadas.map((j) => j.valor_total).filter((v): v is number => v != null).map(Number);
    return {
      chave,
      motoristaId: ordenadas[0].motorista_id,
      motoristaNome: ordenadas[0].motoristas?.nome ?? "Motorista sem nome",
      status: ordenadas[0].status,
      jornadas: ordenadas,
      dias: ordenadas.length,
      kmDeclarado,
      kmGps,
      divergenciaKm: divergencia.km,
      divergenciaPct: divergencia.pct,
      farol,
      valoresPorKm: valores,
      valorTotal: totais.length ? totais.reduce((a, b) => a + b, 0) : null,
      semGps,
    };
  }).sort((a, b) => a.motoristaNome.localeCompare(b.motoristaNome, "pt-BR") || a.status.localeCompare(b.status));
}

function celulaCsv(valor: unknown): string {
  const texto = String(valor ?? "");
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

function numeroCsv(valor: number | null | undefined): string {
  return valor == null ? "" : Number(valor).toFixed(2).replace(".", ",");
}

export function gerarCsvFechamentoKm(jornadas: readonly JornadaKm[]): string {
  const cabecalho = [
    "Motorista", "Data", "Status", "KM inicial", "KM final", "KM declarado",
    "KM GPS estimado", "Divergência km", "Divergência %", "Farol",
    "R$/km aplicado", "Valor total", "Observação",
  ];
  const linhas = [...jornadas]
    .sort((a, b) => (a.motoristas?.nome ?? "").localeCompare(b.motoristas?.nome ?? "", "pt-BR") || a.data.localeCompare(b.data))
    .map((j) => [
      j.motoristas?.nome ?? "",
      j.data.split("-").reverse().join("/"),
      j.status,
      numeroCsv(j.km_inicial),
      numeroCsv(j.km_final),
      numeroCsv(j.km_declarado),
      j.km_gps_estimado == null ? "Sem dados de GPS" : numeroCsv(j.km_gps_estimado),
      numeroCsv(j.divergencia_km),
      numeroCsv(j.divergencia_pct),
      farolKm(j),
      numeroCsv(j.valor_por_km_aplicado),
      numeroCsv(j.valor_total),
      j.observacao ?? "",
    ].map(celulaCsv).join(";"));
  return `\uFEFF${[cabecalho.join(";"), ...linhas].join("\r\n")}\r\n`;
}

export type AcaoPendenteJornadaKm = "abrir-hoje" | "fechar-anterior" | null;

/**
 * Faixa compacta em Pendentes só quando há ação: sem jornada de hoje
 * (abrir) ou jornada aberta de dia anterior (fechar). Aberta hoje e
 * fechada hoje são andamento normal, sem faixa.
 */
export function acaoPendenteJornadaKm(
  jornada: Pick<JornadaKm, "data" | "status"> | null | undefined,
  hoje: string,
): AcaoPendenteJornadaKm {
  if (!jornada) return "abrir-hoje";
  if (jornada.status === "aberto" && jornada.data < hoje) return "fechar-anterior";
  return null;
}

export function dataHojeSaoPaulo(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}
