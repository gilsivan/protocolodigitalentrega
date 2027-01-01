import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { IconAlerta, IconConfirmado, IconData, IconLocal, IconRota, IconSeloPde } from "@/components/icones";
import { useAgora, formatHa } from "@/lib/gps-ao-vivo";
import { StatusBadge } from "@/components/status-badge";
import { MapaEntrega } from "@/components/mapa-entrega";
import { BotoesNotaFiscal, ResumoNotaFiscal } from "@/components/nota-fiscal";
import { useState } from "react";
import { toast } from "sonner";
import { LinksLegais } from "@/components/pagina-legal";
import { EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/protocolo/$token")({
  head: () => ({
    meta: [
      { title: "Portal do Cliente · Confirmação de Entrega" },
      { name: "description", content: "Confirme ou conteste o recebimento da sua entrega." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProtocoloPublico,
});

function ProtocoloPublico() {
  const { token } = Route.useParams();
  const qc = useQueryClient();
  const [contestOpen, setContestOpen] = useState(false);
  const [motivo, setMotivo] = useState("");

  const {
    data: entrega,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["protocolo", token],
    // Cliente acompanha ao vivo: atualiza sozinho enquanto a entrega não
    // resolve (saída do motorista, posição em rota, entrega concluída).
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      if (st === "em_rota") return 10_000;
      if (st === "confirmada" || st === "contestada" || st === "cancelada") return false;
      return 15_000;
    },
    queryFn: async (): Promise<ProtocoloData | null> => {
      const { data, error } = await supabase.rpc("get_protocolo_publico", { _token: token });
      if (!error) return (data as ProtocoloData | null) ?? null;
      // Fallback se a migration do GPS ainda não foi aplicada: leitura
      // direta antiga (sem posição ao vivo), para o link não quebrar.
      const legado = await supabase
        .from("entregas")
        .select("id, protocolo, numero_pedido, cliente_nome, endereco, cidade, estado, produtos, quantidade, status, entregue_at, recebedor_nome, contestado_at, contestacao_motivo, data_prevista, lojas(nome_fantasia)")
        .eq("token_publico", token).maybeSingle();
      if (legado.error) throw legado.error;
      if (!legado.data) return null;
      const { lojas, ...resto } = legado.data as never as Record<string, unknown> & { lojas?: { nome_fantasia: string } };
      return {
        ...(resto as unknown as ProtocoloData),
        loja_nome: lojas?.nome_fantasia ?? null,
        motorista_nome: null,
        data_inicio_rota: null,
        gps_lat_atual: null,
        gps_lng_atual: null,
        gps_atualizado_em: null,
        chave_nfe: null,
        ordem_rota: null,
        paradas_antes: 0,
      };
    },
  });

  const confirmar = useMutation({
    mutationFn: async () => {
      if (!entrega) return;
      const { data, error } = await supabase.rpc("confirmar_protocolo_publico", { _token: token });
      if (!error) {
        if (!data) throw new Error("Esta entrega não está aguardando confirmação.");
        return;
      }
      const legado = await supabase.from("entregas").update({
        status: "confirmada",
        confirmado_at: new Date().toISOString(),
      }).eq("id", entrega.id);
      if (legado.error) throw legado.error;
    },
    onSuccess: () => { toast.success("Recebimento confirmado."); qc.invalidateQueries({ queryKey: ["protocolo", token] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const contestar = useMutation({
    mutationFn: async () => {
      if (!entrega) return;
      if (!motivo.trim()) throw new Error("Descreva o motivo da contestação");
      const { data, error } = await supabase.rpc("contestar_protocolo_publico", { _token: token, _motivo: motivo });
      if (!error) {
        if (!data) throw new Error("Esta entrega não está aguardando confirmação.");
        return;
      }
      const legado = await supabase.from("entregas").update({
        status: "contestada",
        contestado_at: new Date().toISOString(),
        contestacao_motivo: motivo,
      }).eq("id", entrega.id);
      if (legado.error) throw legado.error;
    },
    onSuccess: () => { toast.success("Contestação registrada"); setContestOpen(false); qc.invalidateQueries({ queryKey: ["protocolo", token] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  if (isError && !entrega) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md">
          <EstadoErro
            titulo="Não foi possível carregar sua entrega"
            descricao="O link não foi considerado inválido. A consulta falhou agora; tente novamente antes de falar com a loja."
            onTentarNovamente={() => void refetch()}
            tentando={isFetching}
          />
        </div>
      </div>
    );
  }

  if (!entrega) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="painel w-full max-w-md border-t-4 border-t-warning p-6">
          <p className="micro-label flex items-center gap-2"><IconAlerta className="h-3.5 w-3.5 text-warning" /> Protocolo</p>
          <h1 className="mt-3 font-serif text-2xl font-medium">Protocolo não encontrado</h1>
          <p className="mt-2 text-sm text-muted-foreground">O link pode estar incorreto ou expirado.</p>
        </div>
      </div>
    );
  }

  const alreadyResolved = entrega.status === "confirmada" || entrega.status === "contestada";
  const canConfirm = entrega.status === "entregue";
  // "Aguardando a saída" só antes da rota: em_rota já tem o painel
  // Motorista a caminho, entregue tem confirmar/contestar.
  const aguardandoSaida =
    entrega.status === "pendente" ||
    entrega.status === "motorista_atribuido" ||
    entrega.status === "em_preparacao";
  const cancelada = entrega.status === "cancelada";

  return (
    <div className="min-h-screen bg-background px-4 py-8 md:py-12">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="pb-2">
          <p className="micro-label flex items-center gap-2"><IconSeloPde className="h-6 w-6 text-bronze" /> PDE · Portal do Cliente</p>
          <h1 className="mt-2 break-words font-serif text-3xl font-medium leading-tight sm:text-3xl">Confirmação de recebimento</h1>
          <p className="mt-1 text-sm text-muted-foreground">Loja {entrega.loja_nome ?? "-"}</p>
        </header>

        <section className="space-y-4 painel p-5 md:p-6" aria-label="Dados da entrega">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="micro-label">Protocolo</div>
              <div className="texto-copiavel mt-1 break-all font-mono text-base font-semibold tabular-nums">{entrega.protocolo}</div>
            </div>
            <StatusBadge status={entrega.status} />
          </div>

          <dl className="grid grid-cols-1 gap-4 border-t pt-4 text-sm sm:grid-cols-2 [&>*]:min-w-0">
            <div>
              <dt className="micro-label">Pedido</dt>
              <dd className="texto-copiavel break-words font-medium [overflow-wrap:anywhere]">{entrega.numero_pedido}</dd>
            </div>
            <div>
              <dt className="micro-label">Destinatário</dt>
              <dd className="texto-copiavel break-words font-medium [overflow-wrap:anywhere]">{entrega.cliente_nome}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="micro-label flex items-center gap-1"><IconLocal className="w-3 h-3" /> Endereço</dt>
              <dd className="texto-copiavel">{entrega.endereco}{entrega.cidade && `, ${entrega.cidade}/${entrega.estado ?? ""}`}</dd>
            </div>
            {entrega.data_prevista && (
              <div>
                <dt className="micro-label flex items-center gap-1"><IconData className="w-3 h-3" /> Data prevista</dt>
                <dd>{new Date(entrega.data_prevista).toLocaleDateString("pt-BR")}</dd>
              </div>
            )}
            {entrega.produtos && (
              <div className="sm:col-span-2">
                <dt className="micro-label">Produtos</dt>
                <dd className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{entrega.produtos}</dd>
              </div>
            )}
            {entrega.entregue_at && (
              <div className="border-l-2 border-success bg-success/5 p-3 sm:col-span-2">
                <dt className="text-xs font-semibold text-success">Entregue em {new Date(entrega.entregue_at).toLocaleString("pt-BR")}</dt>
                {entrega.recebedor_nome && <dd className="text-sm mt-1">Recebido por: <strong>{entrega.recebedor_nome}</strong></dd>}
              </div>
            )}
          </dl>
        </section>

        {entrega.status === "em_rota" && <MotoristaACaminho entrega={entrega} />}

        {entrega.chave_nfe && (
          <section className="space-y-3 painel p-5 md:p-6" aria-label="Nota fiscal">
            <div>
              <p className="micro-label">Nota fiscal da sua compra</p>
              <h2 className="mt-1.5 font-serif text-2xl font-medium leading-tight">Abrir a NF-e</h2>
            </div>
            <ResumoNotaFiscal chave={entrega.chave_nfe} />
            <BotoesNotaFiscal chave={entrega.chave_nfe} />
          </section>
        )}

        {alreadyResolved && (
          <div className={`painel border-l-4 p-5 ${entrega.status === "confirmada" ? "border-l-success" : "border-l-warning"}`}>
            <h2 className="font-semibold flex items-center gap-2">
              {entrega.status === "confirmada" ? <><IconConfirmado className="h-5 w-5 text-success" /> Recebimento confirmado</> : <><IconAlerta className="w-5 h-5" /> Contestação registrada</>}
            </h2>
            {entrega.contestacao_motivo && <p className="text-sm mt-2">{entrega.contestacao_motivo}</p>}
          </div>
        )}

        {canConfirm && !alreadyResolved && (
          <section className="space-y-3 painel p-5 md:p-6">
            <h2 className="font-serif text-xl font-medium">Você recebeu esta entrega conforme?</h2>
            <p className="text-sm text-muted-foreground">Confirme o recebimento ou registre uma contestação caso haja divergências.</p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => confirmar.mutate()} disabled={confirmar.isPending}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-md bg-success font-medium text-success-foreground shadow-sm transition-all hover:-translate-y-px hover:shadow-md disabled:opacity-60"
              >
                {confirmar.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <IconConfirmado className="w-5 h-5" />}
                Confirmar recebimento
              </button>
              <button
                onClick={() => setContestOpen(true)}
                className="flex h-12 flex-1 items-center justify-center gap-2 campo font-medium hover:bg-muted/60"
              >
                <IconAlerta className="w-5 h-5" /> Contestar entrega
              </button>
            </div>
          </section>
        )}

        {(aguardandoSaida || cancelada) && (
          <div className="painel p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {cancelada
                ? "Esta entrega foi cancelada pela loja."
                : "Aguardando a saída do motorista. Assim que ele iniciar a rota, você acompanha a posição dele aqui, ao vivo."}
            </p>
          </div>
        )}

        {contestOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setContestOpen(false)}>
            <div className="w-full max-w-md painel p-6 shadow-md" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-serif text-xl font-medium">Contestar entrega</h3>
              <p className="text-sm text-muted-foreground mt-1">Descreva o motivo da contestação:</p>
              <textarea
                value={motivo} onChange={(e) => setMotivo(e.target.value)}
                rows={4}
                className="mt-3 w-full campo p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring/60"
                placeholder="Ex.: Produto errado, quantidade divergente, avaria..."
              />
              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => setContestOpen(false)} className="h-10 campo px-4 text-sm font-medium hover:bg-muted/60">Cancelar</button>
                <button
                  onClick={() => contestar.mutate()} disabled={contestar.isPending}
                  className="flex h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary-hover hover:shadow-md disabled:opacity-60"
                >
                  {contestar.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enviar contestação
                </button>
              </div>
            </div>
          </div>
        )}

        <footer className="space-y-2 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
          <p>
            Seus dados nesta página servem para acompanhar e confirmar esta entrega.
            Não repasse este link. Dúvida sobre seus dados: fale com a loja onde comprou.
          </p>
          <p className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-[0.12em]">Protocolo Digital de Entrega · Registro de confirmação</span>
            <LinksLegais />
          </p>
        </footer>
      </div>
    </div>
  );
}

interface ProtocoloData {
  id: string;
  protocolo: string;
  numero_pedido: string | number;
  cliente_nome: string;
  endereco: string;
  cidade: string | null;
  estado: string | null;
  produtos: string | null;
  quantidade: number | null;
  status: string;
  entregue_at: string | null;
  recebedor_nome: string | null;
  contestado_at: string | null;
  contestacao_motivo: string | null;
  data_prevista: string | null;
  data_inicio_rota: string | null;
  loja_nome: string | null;
  motorista_nome: string | null;
  gps_lat_atual: number | null;
  gps_lng_atual: number | null;
  gps_atualizado_em: string | null;
  chave_nfe: string | null;
  ordem_rota: number | null;
  paradas_antes: number;
}

/** Cliente vendo onde o motorista está, ao vivo, durante a rota dele. */
function MotoristaACaminho({ entrega }: { entrega: ProtocoloData }) {
  const agora = useAgora(true);
  const lat = entrega.gps_lat_atual != null ? Number(entrega.gps_lat_atual) : null;
  const lng = entrega.gps_lng_atual != null ? Number(entrega.gps_lng_atual) : null;
  const ha = formatHa(entrega.gps_atualizado_em, agora);
  const consulta = lat != null && lng != null ? `${lat.toFixed(4)},${lng.toFixed(4)}` : null;
  const destino = [entrega.endereco, entrega.cidade, entrega.estado].filter(Boolean).join(", ") || null;

  return (
    <MapaEntrega
      titulo="Motorista a caminho"
      origem={consulta}
      destino={destino}
      vazioTitulo="Motorista já saiu. Aguardando a primeira posição"
      vazioTexto="A posição aparece aqui assim que o GPS dele responder. Esta página atualiza sozinha."
      cabecalho={
        <div className="border-b px-5 py-4 md:px-6">
          <p className="micro-label flex items-center gap-2">
            <IconRota className="h-3.5 w-3.5 text-bronze" /> Entrega em andamento
          </p>
          <h2 className="mt-1.5 font-serif text-2xl font-medium leading-tight">Motorista a caminho</h2>
          <p className="mt-1 text-sm text-muted-foreground" role="status">
            {entrega.motorista_nome ? `${entrega.motorista_nome} saiu com o seu pedido` : "Seu pedido saiu para entrega"}
            {entrega.data_inicio_rota &&
              ` às ${new Date(entrega.data_inicio_rota).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`}
            {entrega.paradas_antes > 0
              ? ` · antes de você, ${entrega.paradas_antes} ${entrega.paradas_antes === 1 ? "entrega" : "entregas"}`
              : " · você é a próxima parada"}
            {consulta ? (
              <>
                {" · posição "}
                <span className="tabular-nums">{ha ?? "-"}</span>
              </>
            ) : (
              " · aguardando a primeira posição"
            )}
          </p>
        </div>
      }
    />
  );
}
