export interface DadosProva {
  protocolo: string;
  numero_pedido: string | number;
  loja_id: string;
  motorista_id: string | null;
  cliente_nome: string;
  endereco: string;
  cidade: string | null;
  estado: string | null;
  cep: string | null;
  produtos: string | null;
  quantidade: number | null;
  chave_nfe: string | null;
  entregue_at: string | null;
  recebedor_nome: string | null;
  recebedor_documento: string | null;
  lat_entrega: number | null;
  lng_entrega: number | null;
  assinatura_url: string | null;
  foto_recebedor_url: string | null;
  foto_fachada_url: string | null;
}

export interface EvidenciaProva { tipo: string; url: string }

function campo(v: string | number | null | undefined): string {
  return String(v ?? "").replaceAll("|", "/").replaceAll("\n", " ").trim();
}
function coord(v: number | null): string {
  return v == null ? "" : Number(v).toFixed(6);
}
function instante(v: string | null): string {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? campo(v) : d.toISOString();
}

/**
 * Texto canonico da prova. Precisa ser identico ao SQL de
 * verificar_prova: se qualquer dado ou evidencia mudar no banco,
 * o codigo impresso deixa de conferir.
 */
export function textoCanonicoProva(e: DadosProva, evidencias: EvidenciaProva[] = []): string {
  const ev = [...evidencias]
    .sort((a, b) => `${a.tipo}:${a.url}`.localeCompare(`${b.tipo}:${b.url}`))
    .map((v) => `${campo(v.tipo)}:${campo(v.url)}`)
    .join(";");
  return [
    "PDE-PROVA-V1",
    campo(e.protocolo), campo(e.numero_pedido), campo(e.loja_id), campo(e.motorista_id),
    campo(e.cliente_nome), campo(e.endereco), campo(e.cidade), campo(e.estado), campo(e.cep),
    campo(e.produtos), campo(e.quantidade), campo(e.chave_nfe), instante(e.entregue_at),
    campo(e.recebedor_nome), campo(e.recebedor_documento), coord(e.lat_entrega), coord(e.lng_entrega),
    campo(e.assinatura_url), campo(e.foto_recebedor_url), campo(e.foto_fachada_url), ev,
  ].join("|");
}

export function formatarCodigoProva(hex: string): string {
  const limpo = hex.replace(/[^0-9a-f]/gi, "").toUpperCase().slice(0, 20);
  return limpo.match(/.{1,4}/g)?.join("-") ?? "";
}

export function normalizarCodigoProva(codigo: string): string {
  return codigo.replace(/[^0-9a-f]/gi, "").toLowerCase();
}

export async function codigoProva(e: DadosProva, evidencias: EvidenciaProva[] = []): Promise<string> {
  const bytes = new TextEncoder().encode(textoCanonicoProva(e, evidencias));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return formatarCodigoProva(hex);
}
