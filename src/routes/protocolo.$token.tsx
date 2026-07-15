import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Package, CheckCircle2, AlertTriangle, Loader2, MapPin, Calendar } from "lucide-react";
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
    onSuccess: () => { toast.success("Recebimento confirmado. Obrigado!"); qc.invalidateQueries({ queryKey: ["protocolo", token] }); },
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
      <div className="min-h-screen flex items-center justify-center px-4 bg-muted/30">
        <div className="max-w-md text-center bg-card border rounded-2xl p-8 shadow-lg">
          <AlertTriangle className="w-12 h-12 text-warning mx-auto mb-4" />
          <h1 className="text-xl font-bold">Protocolo não encontrado</h1>
          <p className="text-sm text-muted-foreground mt-2">O link pode estar incorreto ou expirado.</p>
        </div>
      </div>
    );
  }

  const alreadyResolved = entrega.status === "confirmada" || entrega.status === "contestada";
  const canConfirm = entrega.status === "entregue";

  return (
    <div className="min-h-screen bg-gradient-to-br from-muted/40 to-background py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="text-center">
          <div className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-full text-sm font-medium">
            <Package className="w-4 h-4" /> Protocolo Digital de Entregas
          </div>
          <h1 className="text-2xl md:text-3xl font-bold mt-4">Confirmação de Recebimento</h1>
          <p className="text-sm text-muted-foreground mt-1">Loja {(entrega as never as { lojas?: { nome_fantasia: string } }).lojas?.nome_fantasia}</p>
        </header>

        <div className="bg-card border rounded-2xl p-6 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase text-muted-foreground font-medium">Protocolo</div>
              <div className="font-mono font-semibold">{entrega.protocolo}</div>
            </div>
            <StatusBadge status={entrega.status} />
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Pedido</dt>
              <dd className="font-medium">{entrega.numero_pedido}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Destinatário</dt>
              <dd className="font-medium">{entrega.cliente_nome}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" /> Endereço</dt>
              <dd>{entrega.endereco}{entrega.cidade && `, ${entrega.cidade}/${entrega.estado ?? ""}`}</dd>
            </div>
            {entrega.data_prevista && (
              <div>
                <dt className="text-xs text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" /> Data prevista</dt>
                <dd>{new Date(entrega.data_prevista).toLocaleDateString("pt-BR")}</dd>
              </div>
            )}
            {entrega.produtos && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Produtos</dt>
                <dd className="whitespace-pre-wrap">{entrega.produtos}</dd>
              </div>
            )}
            {entrega.entregue_at && (
              <div className="sm:col-span-2 bg-success/10 rounded-lg p-3">
                <dt className="text-xs text-success-foreground font-semibold">✓ Entregue em {new Date(entrega.entregue_at).toLocaleString("pt-BR")}</dt>
                {entrega.recebedor_nome && <dd className="text-sm mt-1">Recebido por: <strong>{entrega.recebedor_nome}</strong></dd>}
              </div>
            )}
          </dl>
        </div>

        {alreadyResolved && (
          <div className={`p-6 rounded-2xl border ${entrega.status === "confirmada" ? "bg-success/10 border-success/30" : "bg-warning/10 border-warning/30"}`}>
            <h2 className="font-semibold flex items-center gap-2">
              {entrega.status === "confirmada" ? <><CheckCircle2 className="w-5 h-5 text-success-foreground" /> Recebimento confirmado</> : <><AlertTriangle className="w-5 h-5" /> Contestação registrada</>}
            </h2>
            {entrega.contestacao_motivo && <p className="text-sm mt-2">{entrega.contestacao_motivo}</p>}
          </div>
        )}

        {canConfirm && !alreadyResolved && (
          <div className="bg-card border rounded-2xl p-6 shadow-lg space-y-3">
            <h2 className="font-semibold">Você recebeu esta entrega conforme?</h2>
            <p className="text-sm text-muted-foreground">Confirme o recebimento ou registre uma contestação caso haja divergências.</p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => confirmar.mutate()} disabled={confirmar.isPending}
                className="flex-1 h-12 rounded-md bg-success text-success-foreground font-medium hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {confirmar.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                Confirmar recebimento
              </button>
              <button
                onClick={() => setContestOpen(true)}
                className="flex-1 h-12 rounded-md border-2 border-warning/40 text-warning-foreground hover:bg-warning/10 font-medium flex items-center justify-center gap-2"
              >
                <AlertTriangle className="w-5 h-5" /> Contestar entrega
              </button>
            </div>
          </div>
        )}

        {!canConfirm && !alreadyResolved && (
          <div className="bg-card border rounded-2xl p-6 shadow-sm text-center">
            <p className="text-sm text-muted-foreground">Aguardando finalização da entrega pelo motorista. Você poderá confirmar aqui assim que o pedido for entregue.</p>
          </div>
        )}

        {contestOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setContestOpen(false)}>
            <div className="bg-card rounded-2xl max-w-md w-full p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-semibold text-lg">Contestar entrega</h3>
              <p className="text-sm text-muted-foreground mt-1">Descreva o motivo da contestação:</p>
              <textarea
                value={motivo} onChange={(e) => setMotivo(e.target.value)}
                rows={4}
                className="w-full mt-3 p-3 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="Ex.: Produto errado, quantidade divergente, avaria..."
              />
              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => setContestOpen(false)} className="h-10 px-4 rounded-md border hover:bg-muted text-sm">Cancelar</button>
                <button
                  onClick={() => contestar.mutate()} disabled={contestar.isPending}
                  className="h-10 px-4 rounded-md bg-warning text-warning-foreground text-sm font-medium hover:opacity-90 flex items-center gap-2 disabled:opacity-60"
                >
                  {contestar.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enviar contestação
                </button>
              </div>
            </div>
          </div>
        )}

        <footer className="text-center text-xs text-muted-foreground pt-4">
          Protocolo Digital de Entregas · Rastreabilidade e transparência
        </footer>
      </div>
    </div>
  );
}
