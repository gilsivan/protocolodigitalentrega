import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { supabase } from "@/integrations/supabase/client";

export type OperacaoOffline =
  | { id: string; tipo: "evidencia"; criadoEm: string; entregaId: string; evidenciaTipo: "assinatura" | "foto"; url: string }
  | { id: string; tipo: "ocorrencia"; criadoEm: string; entregaId: string; motivo: string }
  | { id: string; tipo: "km-abrir"; criadoEm: string; motoristaId: string; data: string; kmInicial: number; fotoInicial: string | null }
  | { id: string; tipo: "km-fechar"; criadoEm: string; jornadaId: string; kmFinal: number; fotoFinal: string | null; observacao: string | null };

const CHAVE = "pde-fila-offline-v1";
const EVENTO = "pde-fila-offline";
let sincronizando: Promise<{ enviados: number; restantes: number }> | null = null;

export function novoIdOffline(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
export function ordenarFila(itens: OperacaoOffline[]): OperacaoOffline[] {
  return [...itens].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}
export function mesclarFila(atual: OperacaoOffline[], novo: OperacaoOffline): OperacaoOffline[] {
  return ordenarFila([...atual.filter((i) => i.id !== novo.id), novo]);
}
export function removerItemFila(atual: OperacaoOffline[], id: string): OperacaoOffline[] {
  return ordenarFila(atual.filter((i) => i.id !== id));
}
async function lerRaw(chave: string): Promise<string | null> {
  if (Capacitor.isNativePlatform()) return (await Preferences.get({ key: chave })).value;
  try { return localStorage.getItem(chave); } catch { return null; }
}
async function gravarRaw(chave: string, valor: string | null) {
  if (Capacitor.isNativePlatform()) {
    if (valor == null) await Preferences.remove({ key: chave });
    else await Preferences.set({ key: chave, value: valor });
    return;
  }
  try { if (valor == null) localStorage.removeItem(chave); else localStorage.setItem(chave, valor); } catch { /* armazenamento cheio/indisponível */ }
}
export async function lerFilaOffline(): Promise<OperacaoOffline[]> {
  try { const raw = await lerRaw(CHAVE); const itens = raw ? JSON.parse(raw) : []; return Array.isArray(itens) ? ordenarFila(itens) : []; }
  catch { return []; }
}
async function salvarFila(itens: OperacaoOffline[]) {
  await gravarRaw(CHAVE, JSON.stringify(ordenarFila(itens)));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENTO, { detail: itens.length }));
}
export async function enfileirarOffline(item: OperacaoOffline): Promise<number> {
  const fila = mesclarFila(await lerFilaOffline(), item);
  await salvarFila(fila);
  // No navegador, gravarRaw engole erro de cota do localStorage. Sem
  // confirmar a leitura de volta, a tela diria "salva no aparelho" sem
  // ter salvo nada. Se não persistiu, quem chamou precisa saber.
  const persistida = await lerFilaOffline();
  if (!persistida.some((i) => i.id === item.id)) {
    throw new Error("Não foi possível guardar no aparelho. O armazenamento pode estar cheio.");
  }
  return persistida.length;
}
/** Remove um item ainda não enviado (ex.: assinatura apagada pelo motorista). */
export async function removerDaFilaOffline(id: string): Promise<number> {
  const fila = removerItemFila(await lerFilaOffline(), id);
  await salvarFila(fila);
  return fila.length;
}
export function ouvirFilaOffline(fn: (total: number) => void): () => void {
  const handler = (e: Event) => fn((e as CustomEvent<number>).detail ?? 0);
  window.addEventListener(EVENTO, handler);
  return () => window.removeEventListener(EVENTO, handler);
}
export async function salvarRascunhoOffline(chave: string, valor: unknown) {
  await gravarRaw(`pde-rascunho-${chave}`, valor == null ? null : JSON.stringify(valor));
}
export async function lerRascunhoOffline<T>(chave: string): Promise<T | null> {
  try { const raw = await lerRaw(`pde-rascunho-${chave}`); return raw ? JSON.parse(raw) as T : null; } catch { return null; }
}
async function executar(item: OperacaoOffline): Promise<void> {
  if (item.tipo === "evidencia") {
    const { error } = await supabase.from("evidencias").upsert(
      { entrega_id: item.entregaId, tipo: item.evidenciaTipo, url: item.url, client_id: item.id } as never,
      { onConflict: "client_id", ignoreDuplicates: true },
    );
    if (error) throw error;
  } else if (item.tipo === "ocorrencia") {
    const { error } = await supabase.from("ocorrencias").upsert(
      { entrega_id: item.entregaId, motivo: item.motivo, client_id: item.id } as never,
      { onConflict: "client_id", ignoreDuplicates: true },
    );
    if (error) throw error;
  } else if (item.tipo === "km-abrir") {
    const { error } = await supabase.from("km_jornadas").upsert(
      { motorista_id: item.motoristaId, data: item.data, km_inicial: item.kmInicial, foto_inicial_url: item.fotoInicial, status: "aberto" },
      { onConflict: "motorista_id,data", ignoreDuplicates: true },
    );
    if (error) throw error;
  } else {
    const { error } = await supabase.from("km_jornadas").update({
      km_final: item.kmFinal, foto_final_url: item.fotoFinal, observacao: item.observacao, status: "pendente",
    }).eq("id", item.jornadaId).eq("status", "aberto");
    if (error) throw error;
    void supabase.rpc("calcular_km_gps_jornada", { _jornada_id: item.jornadaId });
  }
}
export function sincronizarFilaOffline(): Promise<{ enviados: number; restantes: number }> {
  if (sincronizando) return sincronizando;
  sincronizando = (async () => {
    let enviados = 0;
    for (const item of await lerFilaOffline()) {
      // Relê antes de enviar: item removido enquanto a fila sincroniza
      // (assinatura apagada) não pode ser enviado nem ressuscitar ao
      // gravar a fila antiga por cima da atual.
      if (!(await lerFilaOffline()).some((i) => i.id === item.id)) continue;
      try {
        await executar(item);
        enviados++;
        await salvarFila(removerItemFila(await lerFilaOffline(), item.id));
      } catch { break; }
    }
    return { enviados, restantes: (await lerFilaOffline()).length };
  })().finally(() => { sincronizando = null; });
  return sincronizando;
}
