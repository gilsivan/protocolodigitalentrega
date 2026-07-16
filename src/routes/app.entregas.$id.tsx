import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { StatusBadge } from "@/components/status-badge";
import { ArrowLeft, MapPin, Copy, PlayCircle, CheckCircle2, XCircle, Truck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";

type EntregaUpdate = Database["public"]["Tables"]["entregas"]["Update"];

export const Route = createFileRoute("/app/entregas/$id")({
  component: EntregaDetalhe,
});

function EntregaDetalhe() {
  const { id } = Route.useParams();
  const router = useRouter();
  const { role, motoristaId } = useAuth();
  const qc = useQueryClient();
  const [receiver, setReceiver] = useState({ nome: "", documento: "", observacoes: "" });

  const { data: entrega, isLoading } = useQuery({
    queryKey: ["entrega", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("*, lojas(nome_fantasia,razao_social), motoristas(nome,veiculo,placa)")
        .eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

  const { data: publicLinkToken } = useQuery({
    queryKey: ["entrega-link", id],
    enabled: role === "admin" || role === "loja",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_entrega_link", { _entrega_id: id });
      if (error) throw error;
      return (data as string | null) ?? null;
    },
  });

  const update = useMutation({
    mutationFn: async (patch: EntregaUpdate) => {
      const { error } = await supabase.from("entregas").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["entrega", id] }); qc.invalidateQueries({ queryKey: ["entregas-list"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  async function iniciarRota() {
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res(p), () => res(null), { enableHighAccuracy: true, timeout: 8000 });
    });
    update.mutate({
      status: "em_rota",
      rota_inicio_at: new Date().toISOString(),
      lat_inicial: pos?.coords.latitude ?? null,
      lng_inicial: pos?.coords.longitude ?? null,
    });
    toast.success("Rota iniciada");
  }

  async function concluirEntrega() {
    if (!receiver.nome) { toast.error("Informe o nome do recebedor"); return; }
    const pos = await new Promise<GeolocationPosition | null>((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res(p), () => res(null), { enableHighAccuracy: true, timeout: 8000 });
    });
    const now = new Date().toISOString();
    update.mutate({
      status: "entregue",
      entregue_at: now,
      rota_fim_at: now,
      recebedor_nome: receiver.nome,
      recebedor_documento: receiver.documento || null,
      entrega_observacoes: receiver.observacoes || null,
      lat_entrega: pos?.coords.latitude ?? null,
      lng_entrega: pos?.coords.longitude ?? null,
      lat_final: pos?.coords.latitude ?? null,
      lng_final: pos?.coords.longitude ?? null,
    });
    toast.success("Entrega concluída");
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (!entrega) return <div className="text-muted-foreground">Entrega não encontrada.</div>;

  const publicLink = publicLinkToken ? `${typeof window !== "undefined" ? window.location.origin : ""}/protocolo/${publicLinkToken}` : "";
  const isDriver = role === "motorista" && motoristaId === entrega.motorista_id;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => router.history.back()} className="p-2 hover:bg-muted rounded-md">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex-1">
          <div className="text-xs text-muted-foreground font-mono">{entrega.protocolo}</div>
          <h1 className="text-xl font-bold">Pedido {entrega.numero_pedido}</h1>
        </div>
        <StatusBadge status={entrega.status} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border rounded-xl p-5 shadow-sm">
            <h2 className="font-semibold mb-4">Destinatário</h2>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <Info label="Nome" value={entrega.cliente_nome} />
              <Info label="Documento" value={entrega.cliente_documento} />
              <Info label="Telefone" value={entrega.cliente_telefone} />
              <Info label="E-mail" value={entrega.cliente_email} />
              <Info label="Endereço" value={entrega.endereco} className="md:col-span-2" />
              <Info label="Cidade/UF" value={entrega.cidade ? `${entrega.cidade}/${entrega.estado ?? ""}` : null} />
              <Info label="Data prevista" value={entrega.data_prevista ? new Date(entrega.data_prevista).toLocaleDateString("pt-BR") : null} />
            </dl>
          </div>

          <div className="bg-card border rounded-xl p-5 shadow-sm">
            <h2 className="font-semibold mb-4">Produtos</h2>
            <p className="text-sm whitespace-pre-wrap">{entrega.produtos || "—"}</p>
            {entrega.quantidade != null && <p className="text-sm mt-2 text-muted-foreground">Quantidade: {entrega.quantidade}</p>}
            {entrega.observacoes && <p className="text-sm mt-3 pt-3 border-t text-muted-foreground">{entrega.observacoes}</p>}
          </div>

          {isDriver && ["motorista_atribuido", "em_preparacao"].includes(entrega.status) && (
            <div className="bg-card border rounded-xl p-5 shadow-sm">
              <h2 className="font-semibold mb-3">Ações do motorista</h2>
              <button onClick={iniciarRota} disabled={update.isPending}
                className="h-11 px-5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2 disabled:opacity-60">
                <PlayCircle className="w-4 h-4" /> Iniciar Rota
              </button>
            </div>
          )}

          {isDriver && entrega.status === "em_rota" && (
            <div className="bg-card border rounded-xl p-5 shadow-sm space-y-3">
              <h2 className="font-semibold">Confirmar entrega</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input placeholder="Nome do recebedor *" value={receiver.nome} onChange={(e) => setReceiver({ ...receiver, nome: e.target.value })}
                  className="h-10 px-3 rounded-md border bg-background" />
                <input placeholder="Documento (opcional)" value={receiver.documento} onChange={(e) => setReceiver({ ...receiver, documento: e.target.value })}
                  className="h-10 px-3 rounded-md border bg-background" />
                <textarea placeholder="Observações" value={receiver.observacoes} onChange={(e) => setReceiver({ ...receiver, observacoes: e.target.value })}
                  className="md:col-span-2 min-h-20 px-3 py-2 rounded-md border bg-background" />
              </div>
              <button onClick={concluirEntrega} disabled={update.isPending}
                className="h-11 px-5 rounded-md bg-success text-success-foreground text-sm font-medium hover:opacity-90 flex items-center gap-2 disabled:opacity-60">
                <CheckCircle2 className="w-4 h-4" /> Concluir Entrega (GPS + horário)
              </button>
            </div>
          )}

          {entrega.entregue_at && (
            <div className="bg-card border rounded-xl p-5 shadow-sm">
              <h2 className="font-semibold mb-4">Confirmação de entrega</h2>
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <Info label="Recebedor" value={entrega.recebedor_nome} />
                <Info label="Documento" value={entrega.recebedor_documento} />
                <Info label="Data / hora" value={new Date(entrega.entregue_at).toLocaleString("pt-BR")} />
                <Info label="GPS" value={entrega.lat_entrega ? `${entrega.lat_entrega}, ${entrega.lng_entrega}` : null} />
                <Info label="Observações" value={entrega.entrega_observacoes} className="md:col-span-2" />
                {entrega.contestado_at && <Info label="Contestação" value={entrega.contestacao_motivo} className="md:col-span-2" />}
              </dl>
            </div>
          )}
        </div>

        <aside className="space-y-6">
          <div className="bg-card border rounded-xl p-5 shadow-sm">
            <h3 className="font-semibold text-sm mb-3">Loja</h3>
            <div className="text-sm">{(entrega as never as { lojas?: { nome_fantasia: string } }).lojas?.nome_fantasia}</div>
          </div>
          <div className="bg-card border rounded-xl p-5 shadow-sm">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><Truck className="w-4 h-4" /> Motorista</h3>
            {(entrega as never as { motoristas?: { nome: string; veiculo: string; placa: string } }).motoristas ? (
              <>
                <div className="text-sm font-medium">{(entrega as never as { motoristas: { nome: string } }).motoristas.nome}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {(entrega as never as { motoristas: { veiculo: string } }).motoristas.veiculo}
                  {" • "}
                  {(entrega as never as { motoristas: { placa: string } }).motoristas.placa}
                </div>
              </>
            ) : <div className="text-sm text-muted-foreground">Não atribuído</div>}
          </div>
          {role !== "motorista" && (
            <div className="bg-card border rounded-xl p-5 shadow-sm">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><MapPin className="w-4 h-4" /> Link do cliente</h3>
              <p className="text-xs text-muted-foreground mb-2">Envie este link para o cliente confirmar o recebimento:</p>
              <div className="flex gap-2">
                <input readOnly value={publicLink} className="flex-1 h-9 px-2 rounded border bg-muted text-xs font-mono" />
                <button
                  onClick={() => { if (publicLink) { navigator.clipboard.writeText(publicLink); toast.success("Copiado"); } }}
                  className="h-9 w-9 flex items-center justify-center rounded border hover:bg-muted"
                  disabled={!publicLink}
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {role !== "motorista" && entrega.status !== "cancelada" && entrega.status !== "confirmada" && (
            <button
              onClick={() => update.mutate({ status: "cancelada" })}
              className="w-full h-10 rounded-md border border-destructive/40 text-destructive hover:bg-destructive/10 text-sm flex items-center justify-center gap-2"
            >
              <XCircle className="w-4 h-4" /> Cancelar entrega
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}

function Info({ label, value, className }: { label: string; value: string | number | null | undefined; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</dt>
      <dd className="mt-0.5">{value || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}
