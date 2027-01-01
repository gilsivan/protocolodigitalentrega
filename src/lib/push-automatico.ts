import { supabase } from "@/integrations/supabase/client";

// Disparo do push automático de entrega (nova entrega para o
// motorista, entrega concluída para a loja).
//
// O evento nasce no banco (trigger + outbox) junto com a criação, a
// troca de motorista ou a conclusão. Aqui só pedimos para a Edge
// Function processar; ela valida o papel de quem chamou, reivindica
// o evento uma única vez e envia.
// Falha aqui nunca desfaz a entrega: o evento fica pendente e o
// próximo disparo (abrir o portal) tenta de novo.

export type ResultadoPushEntrega = {
  status: string;
  enviados: number;
  falhas: number;
  tokensAlvo: number;
  erro?: string;
};

type RespostaProcessamento = {
  processados?: number;
  resultados?: ResultadoPushEntrega[];
};

export function resumirResultadosPush(resultados: ResultadoPushEntrega[] | undefined): ResultadoPushEntrega | null {
  if (!resultados?.length) return null;
  const enviados = resultados.reduce((soma, r) => soma + (r.enviados ?? 0), 0);
  const falhas = resultados.reduce((soma, r) => soma + (r.falhas ?? 0), 0);
  const tokensAlvo = resultados.reduce((soma, r) => soma + (r.tokensAlvo ?? 0), 0);
  const ultimo = resultados[resultados.length - 1];
  const status = enviados > 0 && falhas === 0
    ? "enviado"
    : enviados > 0
      ? "parcial"
      : ultimo.status;
  return { status, enviados, falhas, tokensAlvo, erro: ultimo.erro };
}

export async function dispararPushEntrega(entregaId: string): Promise<ResultadoPushEntrega | null> {
  try {
    const { data, error } = await supabase.functions.invoke("enviar-notificacao", {
      body: { acao: "entrega", entregaId },
    });
    if (error) return { status: "pendente", enviados: 0, falhas: 0, tokensAlvo: 0, erro: error.message };
    return resumirResultadosPush((data as RespostaProcessamento | null)?.resultados);
  } catch {
    return { status: "pendente", enviados: 0, falhas: 0, tokensAlvo: 0 };
  }
}

const CHAVE_ULTIMO_RETRY = "pde-push-pendentes-ultimo";
const INTERVALO_RETRY_MS = 5 * 60_000;

// Retry dos eventos que ficaram pendentes (navegador fechou, rede caiu,
// Firebase fora do ar). No máximo uma vez a cada 5 minutos por aba.
export async function processarPushPendentes(): Promise<void> {
  try {
    const ultimo = Number(sessionStorage.getItem(CHAVE_ULTIMO_RETRY) ?? 0);
    if (Date.now() - ultimo < INTERVALO_RETRY_MS) return;
    sessionStorage.setItem(CHAVE_ULTIMO_RETRY, String(Date.now()));
    await supabase.functions.invoke("enviar-notificacao", { body: { acao: "pendentes" } });
  } catch {
    // Push nunca bloqueia o portal.
  }
}
