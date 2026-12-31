import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CheckCircle2, AlertTriangle, Loader2, MapPin, Calendar } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/protocolo/$token")({
  head: () => ({
    meta: [
      { title: "Confirmação de Entrega — Protocolo Digital" },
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

  const { data: entrega, isLoading } = useQuery({
    queryKey: ["protocolo", token],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("id, protocolo, numero_pedido, cliente_nome, endereco, cidade, estado, produtos, quantidade, status, entregue_at, recebedor_nome, contestado_at, contestacao_motivo, data_prevista, lojas(nome_fantasia)")
        .eq("token_publico", token).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const confirmar = useMutation({
    mutationFn: async () => {
      if (!entrega) return;
      const { error } = await supabase.from("entregas").update({
        status: "confirmada",
        confirmado_at: new Date().toISOString(),
      }).eq("id", entrega.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Recebimento confirmado."); qc.invalidateQueries({ queryKey: ["protocolo", token] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const contestar = useMutation({
    mutationFn: async () => {
      if (!entrega) return;
      if (!motivo.trim()) throw new Error("Descreva o motivo da contestação");
      const { error } = await supabase.from("entregas").update({
        status: "contestada",
        contestado_at: new Date().toISOString(),
        contestacao_motivo: motivo,
      }).eq("id", entrega.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Contestação registrada"); setContestOpen(false); qc.invalidateQueries({ queryKey: ["protocolo", token] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  if (!entrega) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md border-t-2 border-warning bg-card p-6">
          <p className="micro-label flex items-center gap-2"><AlertTriangle className="h-3.5 w-3.5 text-warning" /> Protocolo</p>
          <h1 className="mt-3 font-serif text-2xl font-medium">Protocolo não encontrado</h1>
          <p className="mt-2 text-sm text-muted-foreground">O link pode estar incorreto ou expirado.</p>
        </div>
      </div>
    );
  }

  const alreadyResolved = entrega.status === "confirmada" || entrega.status === "contestada";
  const canConfirm = entrega.status === "entregue";

  return (
    <div className="min-h-screen bg-background px-4 py-8 md:py-12">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="border-b-2 border-foreground pb-5">
          <p className="micro-label">PDE · Protocolo Digital de Entrega</p>
          <h1 className="mt-2 font-serif text-[32px] font-medium leading-tight">Confirmação de recebimento</h1>
          <p className="mt-1 text-sm text-muted-foreground">Loja {(entrega as never as { lojas?: { nome_fantasia: string } }).lojas?.nome_fantasia}</p>
        </header>

        <section className="space-y-4 rounded-md border bg-card p-5 md:p-6" aria-label="Dados da entrega">
          <div className="flex items-center justify-between">
            <div>
              <div className="micro-label">Protocolo</div>
              <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums">{entrega.protocolo}</div>
            </div>
            <StatusBadge status={entrega.status} />
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t text-sm">
            <div>
              <dt className="micro-label">Pedido</dt>
              <dd className="font-medium">{entrega.numero_pedido}</dd>
            </div>
            <div>
              <dt className="micro-label">Destinatário</dt>
              <dd className="font-medium">{entrega.cliente_nome}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="micro-label flex items-center gap-1"><MapPin className="w-3 h-3" /> Endereço</dt>
              <dd>{entrega.endereco}{entrega.cidade && `, ${entrega.cidade}/${entrega.estado ?? ""}`}</dd>
            </div>
            {entrega.data_prevista && (
              <div>
                <dt className="micro-label flex items-center gap-1"><Calendar className="w-3 h-3" /> Data prevista</dt>
                <dd>{new Date(entrega.data_prevista).toLocaleDateString("pt-BR")}</dd>
              </div>
            )}
            {entrega.produtos && (
              <div className="sm:col-span-2">
                <dt className="micro-label">Produtos</dt>
                <dd className="whitespace-pre-wrap">{entrega.produtos}</dd>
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

        {alreadyResolved && (
          <div className={`rounded-md border border-l-2 bg-card p-5 ${entrega.status === "confirmada" ? "border-l-success" : "border-l-warning"}`}>
            <h2 className="font-semibold flex items-center gap-2">
              {entrega.status === "confirmada" ? <><CheckCircle2 className="h-5 w-5 text-success" /> Recebimento confirmado</> : <><AlertTriangle className="w-5 h-5" /> Contestação registrada</>}
            </h2>
            {entrega.contestacao_motivo && <p className="text-sm mt-2">{entrega.contestacao_motivo}</p>}
          </div>
        )}

        {canConfirm && !alreadyResolved && (
          <section className="space-y-3 rounded-md border bg-card p-5 md:p-6">
            <h2 className="font-serif text-xl font-medium">Você recebeu esta entrega conforme?</h2>
            <p className="text-sm text-muted-foreground">Confirme o recebimento ou registre uma contestação caso haja divergências.</p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => confirmar.mutate()} disabled={confirmar.isPending}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[4px] bg-success font-medium text-success-foreground hover:opacity-90 disabled:opacity-60"
              >
                {confirmar.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                Confirmar recebimento
              </button>
              <button
                onClick={() => setContestOpen(true)}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[4px] border border-input bg-card font-medium hover:bg-muted/60"
              >
                <AlertTriangle className="w-5 h-5" /> Contestar entrega
              </button>
            </div>
          </section>
        )}

        {!canConfirm && !alreadyResolved && (
          <div className="rounded-md border bg-card p-6 text-center">
            <p className="text-sm text-muted-foreground">Aguardando finalização da entrega pelo motorista. Você poderá confirmar aqui assim que o pedido for entregue.</p>
          </div>
        )}

        {contestOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setContestOpen(false)}>
            <div className="w-full max-w-md rounded-md border bg-card p-6 shadow-md" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-serif text-xl font-medium">Contestar entrega</h3>
              <p className="text-sm text-muted-foreground mt-1">Descreva o motivo da contestação:</p>
              <textarea
                value={motivo} onChange={(e) => setMotivo(e.target.value)}
                rows={4}
                className="mt-3 w-full rounded-[4px] border border-input bg-card p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring/60"
                placeholder="Ex.: Produto errado, quantidade divergente, avaria..."
              />
              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => setContestOpen(false)} className="h-10 rounded-[4px] border border-input bg-card px-4 text-sm font-medium hover:bg-muted/60">Cancelar</button>
                <button
                  onClick={() => contestar.mutate()} disabled={contestar.isPending}
                  className="flex h-10 items-center gap-2 rounded-[4px] bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
                >
                  {contestar.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enviar contestação
                </button>
              </div>
            </div>
          </div>
        )}

        <footer className="border-t pt-4 text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
          Protocolo Digital de Entrega · Registro de confirmação
        </footer>
      </div>
    </div>
  );
}
