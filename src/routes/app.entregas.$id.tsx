import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  MapPin,
  Copy,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Truck,
  Loader2,
  Navigation,
  Phone,
  MessageCircle,
  Package,
  User,
  FileText,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import { useGpsAoVivo, useAgora, formatHa } from "@/lib/gps-ao-vivo";
import { BotaoImprimir, ComprovanteImpressao } from "@/components/comprovante-impressao";import { ConfirmacaoEntrega } from "@/components/confirmacao-entrega";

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
  const [acaoBusy, setAcaoBusy] = useState(false);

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

  useEffect(() => {
    const channel = supabase
      .channel(`entrega-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "entregas", filter: `id=eq.${id}` }, () => {
        qc.invalidateQueries({ queryKey: ["entrega", id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, qc]);

  const update = useMutation({
    mutationFn: async (patch: EntregaUpdate) => {
      const { error } = await supabase.from("entregas").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["entrega", id] }); qc.invalidateQueries({ queryKey: ["entregas-list"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  async function getPos() {
    return new Promise<GeolocationPosition | null>((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res(p), () => res(null), { enableHighAccuracy: true, timeout: 8000 });
    });
  }

  async function iniciarRota() {
    setAcaoBusy(true);
    const pos = await getPos();
    const now = new Date().toISOString();
    update.mutate({
      status: "em_rota",
      rota_inicio_at: now,
      data_inicio_rota: now,
      lat_inicial: pos?.coords.latitude ?? null,
      lng_inicial: pos?.coords.longitude ?? null,
      gps_lat_atual: pos?.coords.latitude ?? null,
      gps_lng_atual: pos?.coords.longitude ?? null,
      gps_atualizado_em: pos ? now : null,
    });
    toast.success(pos ? "Rota iniciada — GPS capturado" : "Rota iniciada — GPS indisponível");
    setAcaoBusy(false);
  }

  async function concluirEntrega() {
    if (!receiver.nome) { toast.error("Informe o nome do recebedor"); return; }
    setAcaoBusy(true);
    const pos = await getPos();
    const now = new Date().toISOString();
    const inicio = entrega?.data_inicio_rota ?? entrega?.rota_inicio_at;
    const tempo = inicio ? Math.max(0, Math.round((Date.now() - new Date(inicio).getTime()) / 1000)) : null;
    update.mutate({
      status: "entregue",
      entregue_at: now,
      rota_fim_at: now,
      data_fim_rota: now,
      tempo_conclusao_segundos: tempo,
      recebedor_nome: receiver.nome,
      recebedor_documento: receiver.documento || null,
      entrega_observacoes: receiver.observacoes || null,
      lat_entrega: pos?.coords.latitude ?? null,
      lng_entrega: pos?.coords.longitude ?? null,
      lat_final: pos?.coords.latitude ?? null,
      lng_final: pos?.coords.longitude ?? null,
      gps_lat_atual: pos?.coords.latitude ?? entrega?.gps_lat_atual ?? null,
      gps_lng_atual: pos?.coords.longitude ?? entrega?.gps_lng_atual ?? null,
      gps_atualizado_em: pos ? now : entrega?.gps_atualizado_em ?? null,
    });
    toast.success(pos ? "Entrega concluída — GPS capturado" : "Entrega concluída — GPS indisponível");
    setAcaoBusy(false);
  }

  if (isLoading) {
    return (
      <div className="space-y-5" aria-busy="true">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full rounded-md" />
        <Skeleton className="h-32 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
      </div>
    );
  }
  if (!entrega) return <div className="text-muted-foreground">Entrega não encontrada.</div>;

  const publicLink = publicLinkToken ? `${typeof window !== "undefined" ? window.location.origin : ""}/protocolo/${publicLinkToken}` : "";
  const isDriver = role === "motorista" && motoristaId === entrega.motorista_id;

  // Driver-optimized view
  if (isDriver) {
    return <DriverView entrega={entrega} onIniciar={iniciarRota} onConcluir={concluirEntrega} receiver={receiver} setReceiver={setReceiver} pending={update.isPending || acaoBusy} onBack={() => router.history.back()} />;
  }

  const loja = (entrega as never as { lojas?: { nome_fantasia: string } }).lojas;
  const motorista = (entrega as never as { motoristas?: { nome: string; veiculo: string; placa: string } }).motoristas;

  return (
    <>
    <div className="space-y-5 print:hidden">
      <div className="flex items-center gap-3">
        <button onClick={() => router.history.back()} className="p-2 rounded-[3px] hover:bg-muted">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="flex-1">
          <div className="text-xs text-muted-foreground font-mono">{entrega.protocolo}</div>
          <h1 className="font-serif text-[26px] font-medium leading-tight">Pedido {entrega.numero_pedido}</h1>
        </div>
        <BotaoImprimir />
        <StatusBadge status={entrega.status} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-card border rounded-md p-5">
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

          <div className="bg-card border rounded-md p-5">
            <h2 className="font-semibold mb-4">Produtos</h2>
            <p className="text-sm whitespace-pre-wrap">{entrega.produtos || "—"}</p>
            {entrega.quantidade != null && <p className="text-sm mt-2 text-muted-foreground">Quantidade: {entrega.quantidade}</p>}
            {entrega.observacoes && <p className="text-sm mt-3 pt-3 border-t text-muted-foreground">{entrega.observacoes}</p>}
          </div>

          {entrega.entregue_at && (
            <div className="bg-card border rounded-md p-5">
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

        <aside className="space-y-5">
          <div className="bg-card border rounded-md p-5">
            <h3 className="font-semibold text-sm mb-3">Loja</h3>
            <div className="text-sm">{(entrega as never as { lojas?: { nome_fantasia: string } }).lojas?.nome_fantasia}</div>
          </div>
          <div className="bg-card border rounded-md p-5">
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
            {entrega.status === "em_rota" && <PosicaoAoVivo entrega={entrega} />}
          </div>
          <div className="bg-card border rounded-md p-5">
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

          {entrega.status !== "cancelada" && entrega.status !== "confirmada" && (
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
    <ComprovanteImpressao
      entrega={entrega}
      lojaNome={loja?.nome_fantasia}
      motoristaNome={motorista?.nome}
      motoristaVeiculo={motorista?.veiculo}
      motoristaPlaca={motorista?.placa}
      publicLink={publicLink || undefined}
    />
    </>
  );
}

type EntregaRow = Database["public"]["Tables"]["entregas"]["Row"];

function DriverView({
  entrega,
  onIniciar,
  onConcluir,
  receiver,
  setReceiver,
  pending,
  onBack,
}: {
  entrega: EntregaRow;
  onIniciar: () => void;
  onConcluir: () => void;
  receiver: { nome: string; documento: string; observacoes: string };
  setReceiver: (r: { nome: string; documento: string; observacoes: string }) => void;
  pending: boolean;
  onBack: () => void;
}) {
  const enderecoCompleto = [entrega.endereco, entrega.cidade, entrega.estado].filter(Boolean).join(", ");
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(enderecoCompleto)}`;
  const wazeUrl = `https://waze.com/ul?q=${encodeURIComponent(enderecoCompleto)}&navigate=yes`;
  const telUrl = entrega.cliente_telefone ? `tel:${entrega.cliente_telefone.replace(/\D/g, "")}` : "";
  const waNumber = entrega.cliente_telefone?.replace(/\D/g, "");
  const waUrl = waNumber ? `https://wa.me/55${waNumber}` : "";

  const canStart = ["motorista_atribuido", "em_preparacao", "pendente"].includes(entrega.status);
  const canFinish = entrega.status === "em_rota";
  const gps = useGpsAoVivo(entrega.id, canFinish);
  const agora = useAgora(canFinish);
  const done = ["entregue", "confirmada", "contestada"].includes(entrega.status);

  // Fluxo do motorista: um botão grande por vez.
  // Iniciar rota -> Cheguei -> Assinatura/Foto -> Concluir
  const [etapa, setEtapa] = useState<"rota" | "assinatura" | "concluir">("rota");
  const step = done ? 4 : canFinish ? (etapa === "rota" ? 2 : etapa === "assinatura" ? 3 : 4) : 1;

  return (
    <>
    <div className="mx-auto max-w-2xl space-y-5 pb-[calc(10.5rem+env(safe-area-inset-bottom))] lg:pb-24 print:hidden">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 -ml-2 rounded-[3px] hover:bg-muted">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] text-muted-foreground font-mono truncate">{entrega.protocolo}</div>
          <h1 className="truncate font-serif text-[22px] font-medium leading-tight">Pedido {entrega.numero_pedido}</h1>
        </div>
        <BotaoImprimir className="h-9 px-3" />
        <StatusBadge status={entrega.status} />
      </div>

      {/* Stepper */}
      <div className="flex items-center gap-2">
        {[
          { n: 1, label: "Iniciar" },
          { n: 2, label: "Cheguei" },
          { n: 3, label: "Assinatura" },
          { n: 4, label: "Concluir" },
        ].map((s) => (
          <div key={s.n} className="flex-1">
            <div className={`h-1.5 rounded-full ${step >= s.n ? "bg-primary" : "bg-muted"}`} />
            <div className={`text-[11px] mt-1 ${step === s.n ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Live map when em_rota */}
      {canFinish && enderecoCompleto && (
        <div className="bg-card border rounded-md overflow-hidden">
          <iframe
            title="Mapa da rota"
            src={`https://www.google.com/maps?q=${encodeURIComponent(enderecoCompleto)}&output=embed`}
            className="w-full h-64 border-0"
            loading="lazy"
          />
          {entrega.data_inicio_rota && (
            <div className="px-4 py-2 border-t text-xs text-muted-foreground flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" />
              Rota iniciada {new Date(entrega.data_inicio_rota).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </div>
          )}
        </div>
      )}


      {canFinish && (
        <div className="flex items-center gap-2 border bg-card px-4 py-3 text-sm" role="status">
          <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${gps.status === "ao-vivo" ? "bg-success" : gps.status === "negado" || gps.status === "indisponivel" ? "bg-destructive" : "bg-warning"}`} />
          {gps.status === "ao-vivo" ? (
            <span>GPS ao vivo · posição enviada ao cliente <span className="tabular-nums text-muted-foreground">{formatHa(gps.atualizadoEm, agora)}</span></span>
          ) : gps.status === "negado" ? (
            <span>GPS negado — o cliente não vê sua posição. A entrega pode continuar; ative a localização para compartilhar.</span>
          ) : gps.status === "indisponivel" ? (
            <span>GPS indisponível neste aparelho — o cliente não vê sua posição.</span>
          ) : (
            <span className="text-muted-foreground">GPS {gps.status === "sem-sinal" ? "sem sinal" : "aguardando posição"} — tentando compartilhar sua posição com o cliente…</span>
          )}
        </div>
      )}

      {/* Address card - primary focus */}
      <div className="bg-card border rounded-md overflow-hidden">
        <div className="p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] border bg-muted/50 text-foreground">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">Endereço de entrega</div>
              <div className="text-base font-semibold leading-snug mt-0.5 break-words">{entrega.endereco || "—"}</div>
              {(entrega.cidade || entrega.estado) && (
                <div className="text-sm text-muted-foreground mt-0.5">{entrega.cidade}{entrega.estado ? ` / ${entrega.estado}` : ""}</div>
              )}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 border-t">
          <a href={mapsUrl} target="_blank" rel="noreferrer"
            className="h-12 flex items-center justify-center gap-2 text-sm font-medium hover:bg-muted border-r">
            <Navigation className="w-4 h-4" /> Google Maps
          </a>
          <a href={wazeUrl} target="_blank" rel="noreferrer"
            className="h-12 flex items-center justify-center gap-2 text-sm font-medium hover:bg-muted">
            <Navigation className="w-4 h-4" /> Waze
          </a>
        </div>
      </div>

      {/* Customer card */}
      <div className="bg-card border rounded-md overflow-hidden">
        <div className="p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] border bg-muted/50 text-foreground">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">Cliente</div>
              <div className="text-base font-semibold leading-snug mt-0.5 truncate">{entrega.cliente_nome}</div>
              {entrega.cliente_telefone && (
                <div className="text-sm text-muted-foreground mt-0.5">{entrega.cliente_telefone}</div>
              )}
            </div>
          </div>
        </div>
        {entrega.cliente_telefone && (
          <div className="grid grid-cols-2 border-t">
            <a href={telUrl}
              className="h-12 flex items-center justify-center gap-2 text-sm font-medium hover:bg-muted border-r">
              <Phone className="w-4 h-4" /> Ligar
            </a>
            <a href={waUrl} target="_blank" rel="noreferrer"
              className="h-12 flex items-center justify-center gap-2 text-sm font-medium text-success hover:bg-muted">
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          </div>
        )}
      </div>

      {/* Products */}
      <div className="bg-card border rounded-md p-5">
        <div className="flex items-center gap-2 mb-3">
          <Package className="w-4 h-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Produtos</h2>
          {entrega.quantidade != null && (
            <span className="ml-auto rounded-[3px] border bg-card px-2 py-0.5 text-xs font-medium tabular-nums">Qtd: {entrega.quantidade}</span>
          )}
        </div>
        <p className="text-sm whitespace-pre-wrap">{entrega.produtos || "—"}</p>
        {entrega.observacoes && (
          <div className="mt-4 pt-4 border-t flex gap-2">
            <FileText className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{entrega.observacoes}</p>
          </div>
        )}
      </div>

      {/* Data prevista */}
      {entrega.data_prevista && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
          <Clock className="w-4 h-4" />
          Previsão: {new Date(entrega.data_prevista).toLocaleDateString("pt-BR")}
        </div>
      )}

      {/* Finish form */}
      {canFinish && etapa === "assinatura" && (
        <div className="bg-card border rounded-md p-5 space-y-3">
          <h2 className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" /> Confirmar entrega
          </h2>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Nome do recebedor *</label>
              <input
                placeholder="Ex: João Silva"
                value={receiver.nome}
                onChange={(e) => setReceiver({ ...receiver, nome: e.target.value })}
                className="w-full h-11 px-3 mt-1 rounded-[4px] border border-input bg-card"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Documento (opcional)</label>
              <input
                placeholder="RG ou CPF"
                value={receiver.documento}
                onChange={(e) => setReceiver({ ...receiver, documento: e.target.value })}
                className="w-full h-11 px-3 mt-1 rounded-[4px] border border-input bg-card"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Observações</label>
              <textarea
                placeholder="Alguma observação sobre a entrega?"
                value={receiver.observacoes}
                onChange={(e) => setReceiver({ ...receiver, observacoes: e.target.value })}
                className="w-full min-h-20 px-3 py-2 mt-1 rounded-[4px] border border-input bg-card"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation summary */}
      {done && entrega.entregue_at && (
        <div className="rounded-md border border-success/40 bg-success/5 p-5">
          <div className="flex items-center gap-2 text-success font-semibold mb-3">
            <CheckCircle2 className="w-5 h-5" /> Entrega concluída
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Info label="Recebedor" value={entrega.recebedor_nome} />
            <Info label="Documento" value={entrega.recebedor_documento} />
            <Info label="Data / hora" value={new Date(entrega.entregue_at).toLocaleString("pt-BR")} />
            <Info label="Tempo total" value={entrega.tempo_conclusao_segundos ? formatDuration(entrega.tempo_conclusao_segundos) : null} />
            {entrega.entrega_observacoes && <Info label="Observações" value={entrega.entrega_observacoes} className="col-span-2" />}
          </dl>
        </div>
      )}

      {canFinish && etapa === "assinatura" && <ConfirmacaoEntrega entregaId={entrega.id} />}

      {/* Etapa concluir: resumo */}
      {canFinish && etapa === "concluir" && (
        <div className="bg-card border rounded-md p-5 space-y-3">
          <h2 className="font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" /> Pronto para concluir
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Info label="Recebedor" value={receiver.nome} />
            <Info label="Documento" value={receiver.documento} />
            <Info label="Endereço" value={enderecoCompleto} className="col-span-2" />
            {receiver.observacoes && <Info label="Observações" value={receiver.observacoes} className="col-span-2" />}
          </dl>
          <button type="button" onClick={() => setEtapa("assinatura")} className="text-sm text-primary hover:underline">
            Voltar para assinatura/foto
          </button>
        </div>
      )}      {/* Sticky action bar */}
      {(canStart || canFinish) && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t bg-card p-3 lg:sticky lg:bottom-4 lg:border">
          <div className="max-w-2xl mx-auto">
            {canStart && (
              <button onClick={onIniciar} disabled={pending}
                className="w-full h-14 rounded-[4px] bg-primary text-primary-foreground text-base font-semibold hover:bg-primary-hover flex items-center justify-center gap-2 disabled:opacity-60">
                {pending ? <Loader2 className="w-5 h-5 animate-spin" /> : <PlayCircle className="w-5 h-5" />}
                {pending ? "Capturando GPS..." : "Iniciar rota"}
              </button>
            )}
            {canFinish && etapa === "rota" && (
              <button onClick={() => setEtapa("assinatura")} disabled={pending}
                className="w-full h-14 rounded-[4px] bg-primary text-primary-foreground text-base font-semibold hover:bg-primary-hover flex items-center justify-center gap-2 disabled:opacity-60">
                <MapPin className="w-5 h-5" /> Cheguei no local
              </button>
            )}
            {canFinish && etapa === "assinatura" && (
              <button onClick={() => setEtapa("concluir")} disabled={pending || !receiver.nome}
                className="w-full h-14 rounded-[4px] bg-primary text-primary-foreground text-base font-semibold hover:bg-primary-hover flex items-center justify-center gap-2 disabled:opacity-50">
                <FileText className="w-5 h-5" /> {receiver.nome ? "Continuar para concluir" : "Informe o recebedor"}
              </button>
            )}
            {canFinish && etapa === "concluir" && (
              <button onClick={onConcluir} disabled={pending || !receiver.nome}
                className="w-full h-14 rounded-[4px] bg-success text-success-foreground text-base font-semibold hover:opacity-90 flex items-center justify-center gap-2 disabled:opacity-50">
                {pending ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                {pending ? "Capturando GPS..." : "Concluir entrega"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
    <ComprovanteImpressao entrega={entrega} />
    </>
  );
}

function PosicaoAoVivo({ entrega }: { entrega: EntregaRow }) {
  const agora = useAgora(true);
  const ha = formatHa(entrega.gps_atualizado_em, agora);
  return (
    <div className="mt-3 border-t pt-3 text-sm" role="status">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${entrega.gps_lat_atual != null ? "bg-success" : "bg-warning"}`} />
        {entrega.gps_lat_atual != null && entrega.gps_lng_atual != null ? (
          <span>
            Motorista a caminho · posição <span className="tabular-nums">{ha ?? "—"}</span>
            <span className="block text-xs tabular-nums text-muted-foreground">
              {Number(entrega.gps_lat_atual).toFixed(5)}, {Number(entrega.gps_lng_atual).toFixed(5)}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">Aguardando posição do motorista…</span>
        )}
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

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}min` : `${h}h`;
}
