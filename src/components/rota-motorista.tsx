import { Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { IconRota } from "@/components/icones";
import { StatusBadge } from "@/components/status-badge";
import { atribuirOrdens, entregasParaRota, moverNaRota, ordenarPorRota } from "@/lib/rota";

export interface EntregaPlano {
  id: string;
  cliente_nome: string;
  endereco: string;
  cidade: string | null;
  numero_pedido: string | number;
  protocolo: string;
  status: string;
  ordem_rota: number | null;
  created_at: string;
  lojas?: { nome_fantasia: string } | null;
}

/**
 * Montagem da rota do motorista. Ele pega entregas de uma ou de varias
 * lojas, coloca na ordem que quer entregar e inicia tudo de uma vez.
 * A ordem fica gravada em ordem_rota e vale para loja, admin e cliente.
 */
export function RotaMotorista({ entregas }: { entregas: EntregaPlano[] }) {
  const router = useRouter();
  const qc = useQueryClient();
  const relevantes = useMemo(() => entregasParaRota(entregas), [entregas]);
  const assinatura = relevantes.map((e) => `${e.id}:${e.status}:${e.ordem_rota ?? ""}`).join("|");
  const [ordem, setOrdem] = useState<EntregaPlano[]>(() => atribuirOrdens(ordenarPorRota(relevantes)));
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [iniciando, setIniciando] = useState(false);

  useEffect(() => {
    const lista = atribuirOrdens(ordenarPorRota(relevantes));
    setOrdem(lista);
    setSelecionadas(new Set(lista.filter((e) => e.status !== "em_rota").map((e) => e.id)));
    // assinatura resume id, status e ordem vindos do servidor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assinatura]);

  const salvarOrdem = useMutation({
    mutationFn: async (lista: EntregaPlano[]) => {
      for (const e of lista) {
        const { error } = await supabase.from("entregas").update({ ordem_rota: e.ordem_rota }).eq("id", e.id);
        if (error) throw error;
      }
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["entregas-dash"] }); void qc.invalidateQueries({ queryKey: ["motorista-rota"] }); },
    onError: (e: Error) => toast.error(`Não foi possível salvar a ordem. ${e.message}`),
  });

  if (relevantes.length === 0) return null;
  const emRota = ordem.filter((e) => e.status === "em_rota");
  const aguardando = ordem.filter((e) => e.status !== "em_rota");
  const escolhidas = ordem.filter((e) => e.status !== "em_rota" && selecionadas.has(e.id));
  const proxima = emRota[0] ?? escolhidas[0] ?? null;

  function mover(id: string, direcao: -1 | 1) {
    const nova = moverNaRota(ordem, id, direcao);
    setOrdem(nova);
    salvarOrdem.mutate(nova);
  }

  async function anexarPosicao(ids: string[]) {
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res(p), () => res(null), { enableHighAccuracy: true, timeout: 8000 });
    });
    if (!pos) return;
    const agora = new Date().toISOString();
    let falhas = 0;
    for (const id of ids) {
      const { error } = await supabase.from("entregas").update({
        lat_inicial: pos.coords.latitude,
        lng_inicial: pos.coords.longitude,
        gps_lat_atual: pos.coords.latitude,
        gps_lng_atual: pos.coords.longitude,
        gps_atualizado_em: agora,
      }).eq("id", id);
      if (error) falhas += 1;
    }
    if (falhas > 0) {
      toast.warning("A rota foi iniciada, mas a posição do GPS não foi anexada a todas as entregas.");
      return;
    }
    qc.invalidateQueries({ queryKey: ["entregas-dash"] });
    qc.invalidateQueries({ queryKey: ["motorista-rota"] });
  }

  async function iniciarRota() {
    if (escolhidas.length === 0) return;
    setIniciando(true);
    const agora = new Date().toISOString();
    const iniciadas: EntregaPlano[] = [];
    let falhas = 0;
    // Transição primeiro: GPS não segura a saída do motorista.
    for (const e of escolhidas) {
      const { error } = await supabase.from("entregas").update({
        status: "em_rota",
        ordem_rota: e.ordem_rota,
        rota_inicio_at: agora,
        data_inicio_rota: agora,
      }).eq("id", e.id);
      if (error) falhas += 1;
      else iniciadas.push(e);
    }
    setIniciando(false);
    await qc.invalidateQueries({ queryKey: ["entregas-dash"] });
    await qc.invalidateQueries({ queryKey: ["motorista-rota"] });
    if (iniciadas.length === 0) { toast.error("Não foi possível iniciar a rota. Confira a conexão e tente de novo."); return; }
    if (falhas > 0) {
      toast.warning(`Rota iniciada com ${iniciadas.length} de ${escolhidas.length} entregas. ${falhas} não saíram, tente iniciar de novo.`);
    } else {
      toast.success(iniciadas.length === 1 ? "Rota iniciada com 1 entrega." : `Rota iniciada com ${iniciadas.length} entregas.`);
    }
    // Posição entra depois, em segundo plano, para todas que saíram.
    void anexarPosicao(iniciadas.map((e) => e.id));
    const primeira = emRota[0] ?? iniciadas[0];
    if (primeira) router.navigate({ to: "/app/entregas/$id", params: { id: primeira.id } });
  }

  return (
    <section className="painel overflow-hidden" aria-label="Minha rota">
      <div className="border-b px-3 py-2 sm:px-5 sm:py-4">
        <p className="micro-label hidden items-center gap-2 sm:flex"><IconRota className="h-4 w-4 text-bronze" /> Minha rota</p>
        <h2 className="font-serif text-lg font-medium leading-tight sm:mt-1 sm:text-3xl">
          {emRota.length > 0 ? `Rota em andamento · ${emRota.length}` : "Ordem das entregas"}
        </h2>
        <p className="mt-1.5 hidden text-[15px] leading-snug text-muted-foreground sm:block">
          Use as setas para dizer qual entrega vai primeiro. Pode misturar lojas na mesma rota.
        </p>
      </div>
      <ol className="divide-y">
        {ordem.map((e, i) => {
          const ativa = e.status === "em_rota";
          return (
            <li key={e.id} className={`flex items-stretch gap-1.5 px-2 py-2 sm:gap-3 sm:px-5 sm:py-4 ${proxima?.id === e.id ? "bg-bronze/8" : ""}`}>
              <span className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold tabular-nums text-primary-foreground sm:h-8 sm:w-8 sm:text-sm">{i + 1}</span>
                {!ativa && (
                  <label className="flex h-11 w-11 cursor-pointer items-center justify-center" aria-label={`Incluir ${e.cliente_nome} nesta rota`}>
                    <input
                      type="checkbox"
                      checked={selecionadas.has(e.id)}
                      onChange={(ev) => setSelecionadas((s) => { const n = new Set(s); if (ev.target.checked) n.add(e.id); else n.delete(e.id); return n; })}
                      className="h-5 w-5 shrink-0 accent-[#6f5836] sm:h-[22px] sm:w-[22px]"
                    />
                  </label>
                )}
              </span>
              <Link to="/app/entregas/$id" params={{ id: e.id }} className="min-w-0 flex-1 py-0.5">
                <strong className="block break-words text-[15px] font-semibold leading-snug sm:text-lg">{e.cliente_nome}</strong>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  {proxima?.id === e.id && <span className="whitespace-nowrap rounded-full bg-bronze/15 px-1.5 py-0.5 text-[11px] font-semibold leading-4 text-bronze">Próxima parada</span>}
                  <StatusBadge status={e.status} className="px-2 py-0.5 text-xs" />
                </span>
                <span className="mt-1.5 block break-words text-[13px] font-medium leading-snug sm:text-[15px]">
                  {e.lojas?.nome_fantasia ? `Loja ${e.lojas.nome_fantasia}` : "Loja não informada"}
                </span>
                <span className="block break-words text-[13px] font-medium leading-snug sm:text-[15px]">Pedido {e.numero_pedido}</span>
                <span className="mt-0.5 block break-words text-[13px] leading-snug text-muted-foreground sm:text-sm">
                  {[e.endereco, e.cidade].filter(Boolean).join(", ") || "Endereço não informado"}
                </span>
              </Link>
              <span className="flex shrink-0 flex-col justify-center gap-1 sm:gap-1.5">
                <button type="button" aria-label={`Subir ${e.cliente_nome} na rota`} disabled={i === 0 || salvarOrdem.isPending} onClick={() => mover(e.id, -1)} className="flex h-11 w-11 items-center justify-center campo disabled:opacity-35"><ArrowUp className="h-4 w-4 sm:h-[18px] sm:w-[18px]" /></button>
                <button type="button" aria-label={`Descer ${e.cliente_nome} na rota`} disabled={i === ordem.length - 1 || salvarOrdem.isPending} onClick={() => mover(e.id, 1)} className="flex h-11 w-11 items-center justify-center campo disabled:opacity-35"><ArrowDown className="h-4 w-4 sm:h-[18px] sm:w-[18px]" /></button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-2 border-t px-3 py-2 sm:gap-3 sm:px-5 sm:py-4">
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-muted-foreground sm:text-[15px]" role="status">
          {aguardando.length === 0
            ? "Rota iniciada."
            : escolhidas.length === 0
              ? "Marque uma entrega."
              : `${escolhidas.length} selecionada${escolhidas.length === 1 ? "" : "s"}.`}
        </p>
        {proxima && emRota.length > 0 && (
          <Link to="/app/entregas/$id" params={{ id: proxima.id }} className="flex min-h-10 shrink-0 items-center justify-center rounded-md border px-3 text-sm font-semibold hover:bg-muted/60 sm:min-h-12 sm:px-5 sm:text-[15px]">Próxima parada</Link>
        )}
        {aguardando.length > 0 && (
          <button type="button" disabled={iniciando || escolhidas.length === 0} onClick={iniciarRota} className="flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 sm:min-h-12 sm:px-5 sm:text-[15px]">
            {iniciando ? <Loader2 className="h-5 w-5 animate-spin" /> : <IconRota className="h-5 w-5" />}
            {iniciando ? "Iniciando..." : escolhidas.length > 1 ? `Iniciar rota (${escolhidas.length})` : "Iniciar rota"}
          </button>
        )}
      </div>
    </section>
  );
}
