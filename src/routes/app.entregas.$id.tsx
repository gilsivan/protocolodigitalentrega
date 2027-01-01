import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Copy, Loader2, MessageCircle, Check, ExternalLink } from "lucide-react";
import { IconCliente, IconConfirmado, IconDocumento, IconLocal, IconMotorista, IconProtocolo, IconRota, IconTempo } from "@/components/icones";
import { toast } from "sonner";
import { LinksLegais } from "@/components/pagina-legal";
import { useEffect, useRef, useState } from "react";
import { useGpsAoVivo, useAgora, formatHa } from "@/lib/gps-ao-vivo";
import { BotaoImprimir, ComprovanteImpressao } from "@/components/comprovante-impressao";
import { BotoesNotaFiscal, CampoChaveNfe, ResumoNotaFiscal } from "@/components/nota-fiscal";
import { MapaEntrega } from "@/components/mapa-entrega";
import { formatarChaveNfe, validarChaveNfe } from "@/lib/nfe";
import { ENTREGAS_SELECT_DETALHE, ENTREGAS_SELECT_DETALHE_MOTORISTA, type EntregaSemTelefone } from "@/lib/entrega-select";import { ConfirmacaoEntrega, type ConfirmacaoEntregaHandle, type EstadoProvaMotorista } from "@/components/confirmacao-entrega";
import { posicaoNaRota, proximaDaRota } from "@/lib/rota";
import { useWakeLock } from "@/lib/pwa";
import { ProvaEntregaCard } from "@/components/prova-entrega";
import { ConfirmarAcao } from "@/components/confirmar-acao";
import { EstadoErro } from "@/components/estado-erro";
import { LinhaTempoEntrega } from "@/components/linha-tempo-entrega";
import { idadeEntrega } from "@/lib/entregas-operacionais";
import { dispararPushEntrega } from "@/lib/push-automatico";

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

  const {
    data: entrega,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["entrega", id],
    queryFn: async () => {
      // LGPD: nunca trazer cliente_telefone nesta query: o motorista não
      // vê o número do cliente. Loja/admin buscam pela RPC abaixo.
      const { data, error } = role === "motorista"
        ? await supabase.from("entregas").select(ENTREGAS_SELECT_DETALHE_MOTORISTA).eq("id", id).single()
        : await supabase.from("entregas").select(ENTREGAS_SELECT_DETALHE).eq("id", id).single();
      if (error) throw error;
      // Normaliza o ramo do motorista (sem documento/e-mail do cliente).
      return {
        ...data,
        cliente_documento: ("cliente_documento" in data ? data.cliente_documento : null) as string | null,
        cliente_email: ("cliente_email" in data ? data.cliente_email : null) as string | null,
      };
    },
  });

  const { data: rotaIrmaos } = useQuery({
    queryKey: ["rota-irmaos", entrega?.motorista_id],
    enabled: role === "motorista" && !!entrega?.motorista_id,
    queryFn: async () => {
      const { data, error } = await supabase.from("entregas")
        .select("id, status, ordem_rota, created_at, cliente_nome, endereco, cidade")
        .eq("motorista_id", entrega!.motorista_id!)
        .in("status", ["em_rota", "pendente", "motorista_atribuido", "em_preparacao"]);
      if (error) throw error;
      return data ?? [];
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

  // Telefone do cliente: só loja/admin, via RPC protegida no banco.
  const { data: clienteTelefone } = useQuery({
    queryKey: ["entrega-telefone", id],
    enabled: role === "admin" || role === "loja",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_entrega_telefone", { _entrega_id: id });
      if (!error) return (data as string | null) ?? null;
      // Fallback só enquanto a migration não foi aplicada (a leitura
      // direta é revogada junto com a criação da RPC).
      const legado = await supabase.from("entregas").select("cliente_telefone").eq("id", id).maybeSingle();
      return legado.data?.cliente_telefone ?? null;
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
    onError: () => toast.error("Não foi possível salvar a alteração. Confira a conexão e tente novamente."),
  });

  async function getPos() {
    return new Promise<GeolocationPosition | null>((res) => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition((p) => res(p), () => res(null), { enableHighAccuracy: true, timeout: 8000 });
    });
  }

  async function anexarPosicao(patchPosicao: (pos: GeolocationPosition) => EntregaUpdate) {
    const pos = await getPos();
    if (!pos) return;
    const { error } = await supabase.from("entregas").update(patchPosicao(pos)).eq("id", id);
    if (error) {
      toast.warning("A ação foi registrada, mas a posição do GPS não foi anexada.");
      return;
    }
    qc.invalidateQueries({ queryKey: ["entrega", id] });
  }

  async function iniciarRota() {
    setAcaoBusy(true);
    const now = new Date().toISOString();
    try {
      await update.mutateAsync({
        status: "em_rota",
        rota_inicio_at: now,
        data_inicio_rota: now,
      });
    } catch {
      setAcaoBusy(false);
      return;
    }
    toast.success("Rota iniciada.");
    setAcaoBusy(false);
    // GPS não segura a saída: anexa depois, sem bloquear o motorista.
    void anexarPosicao((pos) => ({
      lat_inicial: pos.coords.latitude,
      lng_inicial: pos.coords.longitude,
      gps_lat_atual: pos.coords.latitude,
      gps_lng_atual: pos.coords.longitude,
      gps_atualizado_em: new Date().toISOString(),
    }));
  }

  async function concluirEntrega(avisoRegistro?: string | null) {
    if (!receiver.nome.trim()) { toast.error("Informe o nome do recebedor"); return; }
    setAcaoBusy(true);
    const now = new Date().toISOString();
    const inicio = entrega?.data_inicio_rota ?? entrega?.rota_inicio_at;
    const tempo = inicio ? Math.max(0, Math.round((Date.now() - new Date(inicio).getTime()) / 1000)) : null;
    const proxima = proximaDaRota(rotaIrmaos ?? [], id);
    const observacoes = [receiver.observacoes.trim(), avisoRegistro?.trim()].filter(Boolean).join("\n");
    try {
      await update.mutateAsync({
        status: "entregue",
        entregue_at: now,
        rota_fim_at: now,
        data_fim_rota: now,
        tempo_conclusao_segundos: tempo,
        recebedor_nome: receiver.nome.trim(),
        recebedor_documento: receiver.documento.trim() || null,
        entrega_observacoes: observacoes || null,
      });
    } catch {
      setAcaoBusy(false);
      return;
    }
    // Avisa a loja dona (push de entrega concluída). O evento já
    // nasceu no banco; aqui só disparamos o processamento, sem
    // travar o motorista se a rede falhar.
    void dispararPushEntrega(id);
    toast.success(proxima ? "Entrega concluída. Abrindo a próxima parada." : "Entrega concluída. Comprovante enviado para a loja.");
    setAcaoBusy(false);
    qc.invalidateQueries({ queryKey: ["rota-irmaos"] });
    qc.invalidateQueries({ queryKey: ["entregas-dash"] });
    // Posição final entra depois da conclusão confirmada pelo servidor.
    void anexarPosicao((pos) => ({
      lat_entrega: pos.coords.latitude,
      lng_entrega: pos.coords.longitude,
      lat_final: pos.coords.latitude,
      lng_final: pos.coords.longitude,
      gps_lat_atual: pos.coords.latitude,
      gps_lng_atual: pos.coords.longitude,
      gps_atualizado_em: new Date().toISOString(),
    }));
    if (proxima) router.navigate({ to: "/app/entregas/$id", params: { id: proxima.id } });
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
  if (isError && !entrega) {
    return (
      <EstadoErro
        titulo="Não foi possível carregar esta entrega"
        descricao="Isso não significa que ela foi apagada ou cancelada. A consulta falhou, então nenhuma ação foi liberada nesta tela."
        onTentarNovamente={() => void refetch()}
        tentando={isFetching}
      />
    );
  }
  if (!entrega) return <div className="text-muted-foreground">Entrega não encontrada.</div>;

  const publicLink = publicLinkToken ? `${typeof window !== "undefined" ? window.location.origin : ""}/protocolo/${publicLinkToken}` : "";
  const isDriver = role === "motorista" && motoristaId === entrega.motorista_id;

  // Driver-optimized view
  if (isDriver) {
    return <DriverView entrega={entrega} rotaInfo={posicaoNaRota(rotaIrmaos ?? [], id)} proximaNome={proximaDaRota(rotaIrmaos ?? [], id)?.cliente_nome ?? null} onIniciar={iniciarRota} onConcluir={concluirEntrega} receiver={receiver} setReceiver={setReceiver} pending={update.isPending || acaoBusy} onBack={() => router.history.back()} />;
  }

  const loja = (entrega as never as { lojas?: { nome_fantasia: string } }).lojas;
  const motorista = (entrega as never as { motoristas?: { nome: string; veiculo: string; placa: string } }).motoristas;

  return (
    <>
    <div className="space-y-5 print:hidden">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => router.history.back()} className="shrink-0 p-2 rounded-sm hover:bg-muted">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0 flex-1 basis-40">
          <div className="texto-copiavel hidden truncate font-mono text-xs text-muted-foreground sm:block">{entrega.protocolo}</div>
          <h1 className="truncate font-serif text-3xl font-medium leading-tight">Pedido {entrega.numero_pedido}</h1>
        </div>
        <BotaoImprimir />
        <StatusBadge status={entrega.status} />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,3fr)_minmax(15rem,2fr)] xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <div className="painel p-5">
            <h2 className="font-semibold mb-4">Destinatário</h2>
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <Info label="Nome" value={entrega.cliente_nome} />
              <Info label="Documento" value={entrega.cliente_documento} />
              <Info label="Telefone" value={clienteTelefone} />
              <Info label="E-mail" value={entrega.cliente_email} />
              <Info label="Endereço" value={entrega.endereco} className="md:col-span-2" />
              <Info label="Cidade/UF" value={entrega.cidade ? `${entrega.cidade}/${entrega.estado ?? ""}` : null} />
              <Info label="Data prevista" value={entrega.data_prevista ? new Date(entrega.data_prevista).toLocaleDateString("pt-BR") : null} />
            </dl>
          </div>

          <div className="painel p-5">
            <h2 className="font-semibold mb-4">Produtos</h2>
            <p className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{entrega.produtos || "-"}</p>
            {entrega.quantidade != null && <p className="text-sm mt-2 text-muted-foreground">Quantidade: {entrega.quantidade}</p>}
            {entrega.observacoes && <p className="mt-3 break-words border-t pt-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">{entrega.observacoes}</p>}
          </div>

          {entrega.entregue_at && (
            <div className="painel p-5">
              <h2 className="font-semibold mb-4">Confirmação de entrega</h2>
              <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <Info label="Recebedor" value={entrega.recebedor_nome} />
                <Info label="Documento" value={entrega.recebedor_documento} />
                <Info label="Data / hora" value={new Date(entrega.entregue_at).toLocaleString("pt-BR")} />
                <Info
                  label="GPS da entrega"
                  value={entrega.lat_entrega
                    ? `Posição registrada perto de ${[entrega.endereco, entrega.cidade].filter(Boolean).join(", ") || "destino informado"}`
                    : null}
                />
                <Info label="Observações" value={entrega.entrega_observacoes} className="md:col-span-2" />
                {entrega.contestado_at && <Info label="Contestação" value={entrega.contestacao_motivo} className="md:col-span-2" />}
              </dl>
            </div>
          )}

          <div className="painel p-5">
            <h2 className="mb-4 font-semibold">Linha do tempo operacional</h2>
            <LinhaTempoEntrega
              entrega={entrega}
              motoristaNome={(entrega as never as { motoristas?: { nome: string } }).motoristas?.nome}
            />
          </div>

          <EvidenciasEGps entrega={entrega} />
          <ProvaEntregaCard entrega={entrega} />
        </div>

        <aside className="min-w-0 space-y-5">
          <div className="painel p-5">
            <h3 className="font-semibold text-sm mb-3">Loja</h3>
            <div className="break-words text-sm">{(entrega as never as { lojas?: { nome_fantasia: string } }).lojas?.nome_fantasia}</div>
          </div>
          <div className="painel p-5">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><IconMotorista className="w-4 h-4" /> Motorista</h3>
            {(entrega as never as { motoristas?: { nome: string; veiculo: string; placa: string } }).motoristas ? (
              <>
                <div className="break-words text-sm font-medium">{(entrega as never as { motoristas: { nome: string } }).motoristas.nome}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {(entrega as never as { motoristas: { veiculo: string } }).motoristas.veiculo}
                  {" • "}
                  {(entrega as never as { motoristas: { placa: string } }).motoristas.placa}
                </div>
              </>
            ) : <div className="text-sm text-muted-foreground">Não atribuído</div>}
            {entrega.ordem_rota != null && <div className="mt-2 text-xs font-medium">Parada {entrega.ordem_rota} da rota do motorista</div>}
            {entrega.status === "em_rota" && <PosicaoAoVivo entrega={entrega} />}
          </div>
          {(role === "admin" || role === "loja") && (
            <NotaFiscalCard
              chaveAtual={entrega.chave_nfe}
              salvando={update.isPending}
              onSalvar={(chave) => update.mutateAsync({ chave_nfe: chave })}
            />
          )}
          <EnviarLinkCliente entrega={entrega} lojaNome={loja?.nome_fantasia} publicLink={publicLink} clienteTelefone={clienteTelefone} />

          {entrega.status !== "cancelada" && entrega.status !== "confirmada" && (
            <ConfirmarAcao
              titulo="Cancelar esta entrega?"
              descricao={`Pedido ${entrega.numero_pedido}, protocolo ${entrega.protocolo}, para ${entrega.cliente_nome}. O motorista deixa de ver esta entrega como ativa e o cliente verá o cancelamento no link. Esta ação não apaga o registro, mas não deve ser usada para corrigir um clique errado.`}
              rotuloConfirmar="Sim, cancelar entrega"
              pendente={update.isPending}
              onConfirmar={() => update.mutate({ status: "cancelada" })}
            >
              <button
                type="button"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-destructive/40 text-sm font-semibold text-destructive hover:bg-destructive/10"
              >
                Cancelar entrega
              </button>
            </ConfirmarAcao>
          )}
        </aside>
      </div>
    </div>
    <ComprovanteImpressao
      entrega={entrega}
      clienteTelefone={clienteTelefone}
      lojaNome={loja?.nome_fantasia}
      motoristaNome={motorista?.nome}
      motoristaVeiculo={motorista?.veiculo}
      motoristaPlaca={motorista?.placa}
      publicLink={publicLink || undefined}
    />
    </>
  );
}

type EntregaRow = EntregaSemTelefone;

function DriverView({
  entrega,
  rotaInfo,
  proximaNome,
  onIniciar,
  onConcluir,
  receiver,
  setReceiver,
  pending,
  onBack,
}: {
  entrega: EntregaRow;
  rotaInfo: { parada: number; total: number; antes: number } | null;
  proximaNome: string | null;
  onIniciar: () => void;
  onConcluir: (avisoRegistro?: string | null) => void;
  receiver: { nome: string; documento: string; observacoes: string };
  setReceiver: (r: { nome: string; documento: string; observacoes: string }) => void;
  pending: boolean;
  onBack: () => void;
}) {
  const enderecoCompleto = [entrega.endereco, entrega.cidade, entrega.estado].filter(Boolean).join(", ");
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(enderecoCompleto)}`;
  const wazeUrl = `https://waze.com/ul?q=${encodeURIComponent(enderecoCompleto)}&navigate=yes`;

  const canStart = ["motorista_atribuido", "em_preparacao", "pendente"].includes(entrega.status);
  const canFinish = entrega.status === "em_rota";
  const gps = useGpsAoVivo(entrega.id, canFinish);
  const telaAcesa = useWakeLock(canFinish);
  const agora = useAgora(canFinish);
  const done = ["entregue", "confirmada", "contestada"].includes(entrega.status);

  // Fluxo do motorista: um botão grande por vez.
  // Iniciar rota -> Cheguei -> Assinatura/Foto -> Concluir
  const [etapa, setEtapa] = useState<"rota" | "cheguei" | "assinatura">("rota");
  const [confirmando, setConfirmando] = useState(false);
  const [estadoProva, setEstadoProva] = useState<EstadoProvaMotorista>({
    pendente: false,
    avisoDispensa: null,
    ocorrenciaPendente: false,
    ocorrenciaTexto: "",
    assinaturaRegistrada: false,
    assinaturaSalvaLocalmente: false,
    fotoRegistrada: false,
  });
  const [ocorrenciaDispensadaTexto, setOcorrenciaDispensadaTexto] = useState<string | null>(null);
  const [registrandoOcorrencia, setRegistrandoOcorrencia] = useState(false);
  const blocoConfirmacaoRef = useRef<HTMLDivElement>(null);
  const nomeRecebedorRef = useRef<HTMLInputElement>(null);
  const confirmacaoRef = useRef<ConfirmacaoEntregaHandle>(null);
  const ocorrenciaPendente = estadoProva.ocorrenciaPendente
    && ocorrenciaDispensadaTexto !== estadoProva.ocorrenciaTexto;
  const step = done ? 5 : canFinish ? (etapa === "rota" ? 2 : etapa === "cheguei" ? 3 : confirmando ? 5 : 4) : 1;

  useEffect(() => {
    if (etapa !== "assinatura") return;
    const timer = window.setTimeout(() => {
      blocoConfirmacaoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (!receiver.nome.trim()) nomeRecebedorRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
    // Só ao entrar na etapa; digitar o nome não deve rolar de novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapa]);

  useEffect(() => {
    setConfirmando(false);
  }, [receiver.nome, receiver.documento, receiver.observacoes, estadoProva.pendente, estadoProva.avisoDispensa, ocorrenciaPendente]);

  const avisoConclusao = [
    estadoProva.avisoDispensa,
    ocorrenciaPendente || (estadoProva.ocorrenciaPendente && ocorrenciaDispensadaTexto === estadoProva.ocorrenciaTexto)
      ? `Ocorrência não registrada pelo motorista: ${estadoProva.ocorrenciaTexto || "texto pendente na tela"}`
      : null,
  ].filter(Boolean).join("\n") || null;

  return (
    <>
    <div className="mx-auto flex max-w-2xl flex-col gap-3 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:gap-5 md:pb-28 print:hidden">
      {/* Header */}
      <div className="order-1 flex items-center gap-2 sm:gap-3">
        <button onClick={onBack} aria-label="Voltar" className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-sm hover:bg-muted">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="texto-copiavel truncate font-mono text-xs text-muted-foreground">{entrega.protocolo}</div>
          <h1 className="truncate font-serif text-[22px] font-medium leading-tight sm:text-2xl">Pedido {entrega.numero_pedido}</h1>
        </div>
        <StatusBadge status={entrega.status} />
      </div>

      {rotaInfo && rotaInfo.total > 1 && (
        <div className="order-2 border bg-card px-3 py-2 text-sm sm:px-4 sm:py-3" role="status">
          <strong>Parada {rotaInfo.parada} de {rotaInfo.total}</strong>
          {rotaInfo.antes > 0
            ? <span className="text-muted-foreground">. Antes desta, {rotaInfo.antes} {rotaInfo.antes === 1 ? "entrega" : "entregas"} na sua rota.</span>
            : <span className="text-muted-foreground">. Esta é a próxima entrega da sua rota.</span>}
          {proximaNome && <span className="text-muted-foreground"> Depois: {proximaNome}.</span>}
        </div>
      )}

      {/* Passos da entrega: onde estou, o que faço agora e o que vem depois */}
      {!done && entrega.status !== "cancelada" && (
        <div className="painel order-5 p-3 sm:p-4" aria-label={`Passo ${step} de 5`}>
          <ol className="flex items-start">
            {[
              { n: 1, label: "Iniciar" },
              { n: 2, label: "Em rota" },
              { n: 3, label: "Cheguei" },
              { n: 4, label: "Assinatura" },
              { n: 5, label: "Concluir" },
            ].map((item, i) => (
              <li key={item.n} className="relative flex flex-1 flex-col items-center text-center" aria-current={step === item.n ? "step" : undefined}>
                {i > 0 && (
                  <span aria-hidden="true" className={`absolute right-1/2 top-4 h-0.5 w-full ${step > item.n - 1 ? "bg-success" : "bg-muted"}`} />
                )}
                <span
                  aria-hidden="true"
                  className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[13px] sm:h-8 sm:w-8 sm:text-sm font-semibold tabular-nums ${
                    step > item.n
                      ? "bg-success text-success-foreground"
                      : step === item.n
                        ? "bg-primary text-primary-foreground ring-4 ring-bronze/25"
                        : "border bg-card text-muted-foreground"
                  }`}
                >
                  {step > item.n ? <Check className="h-4 w-4" /> : item.n}
                </span>
                <span className={`mt-1 px-0.5 text-[11px] leading-tight sm:mt-1.5 sm:text-xs ${step === item.n ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                  {item.label}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-2.5 border-t pt-2 sm:mt-4 sm:pt-3">
            <p className="hidden text-xs font-semibold uppercase tracking-wide text-bronze sm:block">Passo {step} de 5</p>
            <h2 className="text-[15px] font-semibold leading-snug sm:mt-0.5 sm:text-base">
              {step === 1 && "Confira o endereço e saia para a entrega"}
              {step === 2 && "Você está em rota"}
              {step === 3 && "Você chegou no endereço"}
              {step === 4 && "Pegue a assinatura de quem recebeu"}
              {step === 5 && "Confira e conclua a entrega"}
            </h2>
            {step === 3 && (
              <button type="button" onClick={() => setEtapa("rota")} className="mt-2 text-sm font-medium text-primary underline decoration-bronze underline-offset-4">
                Ainda não cheguei, voltar para Em rota
              </button>
            )}
            {step === 4 && (
              <button type="button" onClick={() => setEtapa("cheguei")} className="mt-2 text-sm font-medium text-primary underline decoration-bronze underline-offset-4">
                Voltar
              </button>
            )}
          </div>
        </div>
      )}
      {entrega.status === "cancelada" && (
        <div className="painel order-2 p-3 text-sm sm:p-4">
          <p className="font-semibold">Entrega cancelada</p>
          <p className="mt-1 text-muted-foreground">Não precisa ir até o endereço. Se tiver dúvida, fale com a loja.</p>
        </div>
      )}

      {/* Live map when em_rota */}
      {canFinish && enderecoCompleto && (
        <div className="order-[14]">
        <MapaEntrega
          titulo="Mapa da rota"
          origem={gps.lat != null && gps.lng != null ? `${gps.lat.toFixed(4)},${gps.lng.toFixed(4)}` : null}
          rotuloOrigem="Você"
          destino={enderecoCompleto}
          rotuloDestino="Destino do cliente"
          rodape={
            entrega.data_inicio_rota ? (
              <div className="px-4 py-2 border-t text-xs text-muted-foreground flex items-center gap-2">
                <IconTempo className="w-3.5 h-3.5" />
                Rota iniciada {new Date(entrega.data_inicio_rota).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </div>
            ) : undefined
          }
        />
        </div>
      )}


      {canFinish && (
        <div className="order-[15] flex flex-wrap items-center gap-2 border bg-card px-3 py-2 text-sm sm:px-4 sm:py-3" role="status">
          <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${gps.status === "ao-vivo" ? "bg-success" : gps.status === "negado" || gps.status === "indisponivel" ? "bg-destructive" : "bg-warning"}`} />
          {gps.status === "ao-vivo" ? (
            <span>GPS ao vivo · posição enviada ao cliente <span className="tabular-nums text-muted-foreground">{formatHa(gps.atualizadoEm, agora)}</span></span>
          ) : gps.status === "negado" ? (
            <span>Localização negada. Permita a localização deste site no navegador para o cliente acompanhar você. A entrega pode continuar.</span>
          ) : gps.status === "indisponivel" ? (
            <span>GPS indisponível neste aparelho. O cliente não vê sua posição, mas a entrega continua.</span>
          ) : gps.status === "timeout" ? (
            <span>Sem sinal de GPS ainda. Mantenha esta tela aberta e, se puder, chegue perto de uma janela ou área aberta.</span>
          ) : gps.status === "sem-sinal" ? (
            <span>Sem sinal de GPS ainda. Mantenha esta tela aberta, estamos tentando de novo.</span>
          ) : (
            <span className="text-muted-foreground">
              Procurando sua posição. Se o navegador pedir, permita a localização para o cliente acompanhar.
              {gps.aguardandoDesde != null && agora - gps.aguardandoDesde > 15_000
                ? " Ainda sem sinal: mantenha esta tela aberta."
                : ""}
            </span>
          )}
          <span className="hidden w-full text-xs text-muted-foreground sm:block">
            {telaAcesa === "ativo"
              ? "Tela acesa durante a rota. Se fechar o app, a posição congela na última enviada."
              : "Mantenha esta tela aberta durante a rota. Se fechar o app, a posição congela na última enviada."}
            {" "}Sua posição é compartilhada só durante a rota, com a loja e o cliente desta entrega. <LinksLegais />
          </span>
          {gps.status !== "ao-vivo" && gps.status !== "indisponivel" && (
            <button
              type="button"
              onClick={gps.tentarNovamente}
              className="ml-auto flex h-11 shrink-0 items-center campo px-3 text-sm font-medium hover:bg-muted/60"
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {/* Address card - primary focus */}
      <div className="painel order-3 overflow-hidden">
        <div className="p-3 sm:p-5">
          <div className="flex items-start gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bronze/12 text-bronze sm:h-11 sm:w-11">
              <IconLocal className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">Endereço de entrega</div>
              <div className="texto-copiavel mt-0.5 break-words text-base font-semibold leading-snug">{entrega.endereco || "-"}</div>
              {(entrega.cidade || entrega.estado) && (
                <div className="text-sm text-muted-foreground mt-0.5">{entrega.cidade}{entrega.estado ? ` / ${entrega.estado}` : ""}</div>
              )}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 border-t">
          <a href={mapsUrl} target="_blank" rel="noreferrer"
            className="h-11 flex items-center justify-center gap-2 text-sm font-medium hover:bg-muted border-r sm:h-12">
            <IconRota className="w-4 h-4" /> Google Maps
          </a>
          <a href={wazeUrl} target="_blank" rel="noreferrer"
            className="h-11 flex items-center justify-center gap-2 text-sm font-medium hover:bg-muted sm:h-12">
            <IconRota className="w-4 h-4" /> Waze
          </a>
        </div>
      </div>

      {canFinish && (
        <div className="order-4 flex min-h-11 items-center gap-2 border bg-card px-3 py-1.5 text-sm sm:px-4 sm:py-2" role="status">
          <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${gps.status === "ao-vivo" ? "bg-success" : gps.status === "negado" || gps.status === "indisponivel" ? "bg-destructive" : "bg-warning"}`} />
          <span className="min-w-0 truncate">
            {gps.status === "ao-vivo"
              ? <>GPS ao vivo · posição enviada {formatHa(gps.atualizadoEm, agora)}</>
              : gps.status === "negado"
                ? "Localização negada · a entrega pode continuar"
                : gps.status === "indisponivel"
                  ? "GPS indisponível neste aparelho · a entrega pode continuar"
                  : "Procurando posição do GPS..."}
          </span>
        </div>
      )}

      {/* Customer card */}
      <div className="painel order-6 overflow-hidden">
        <div className="p-3 sm:p-5">
          <div className="flex items-start gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bronze/12 text-bronze sm:h-11 sm:w-11">
              <IconCliente className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs uppercase tracking-wide text-muted-foreground font-semibold">Cliente</div>
              <div className="texto-copiavel mt-0.5 truncate text-base font-semibold leading-snug">{entrega.cliente_nome}</div>
            </div>
          </div>
        </div>
        <div className="hidden border-t px-5 py-3 text-sm text-muted-foreground sm:block">
          Precisa falar com o cliente? Fale com a loja. O contato do cliente fica com a loja.
        </div>
      </div>

      {/* Products */}
      <div className="painel order-7 p-3 sm:p-5">
        <div className="flex items-center gap-2 mb-2 sm:mb-3">
          <IconProtocolo className="w-4 h-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Produtos</h2>
          {entrega.quantidade != null && (
            <span className="ml-auto rounded-sm border bg-card px-2 py-0.5 text-xs font-medium tabular-nums">Qtd: {entrega.quantidade}</span>
          )}
        </div>
        <p className="whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]">{entrega.produtos || "-"}</p>
        {entrega.observacoes && (
          <div className="mt-3 pt-3 border-t flex gap-2 sm:mt-4 sm:pt-4">
            <IconDocumento className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
            <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{entrega.observacoes}</p>
          </div>
        )}
      </div>

      {/* Data prevista */}
      {entrega.data_prevista && (
        <div className="order-8 flex items-center gap-2 px-1 text-sm text-muted-foreground">
          <IconTempo className="w-4 h-4" />
          Previsão: {new Date(entrega.data_prevista).toLocaleDateString("pt-BR")}
        </div>
      )}

      {/* Finish form */}
      {canFinish && etapa === "assinatura" && (
        <div ref={blocoConfirmacaoRef} className="painel order-9 scroll-mt-4 space-y-3 p-3 sm:p-5">
          <h2 className="font-semibold flex items-center gap-2">
            <IconConfirmado className="w-5 h-5 text-success" /> Quem recebeu a entrega?
          </h2>
          <p className="hidden text-sm text-muted-foreground sm:block">Informe o nome e pegue a assinatura logo abaixo. O resto é opcional.</p>
          <div>
            <label htmlFor="recebedor-nome" className="text-xs font-medium text-muted-foreground">Nome do recebedor *</label>
            <input
              ref={nomeRecebedorRef}
              id="recebedor-nome"
              autoComplete="name"
              placeholder="Ex: João Silva"
              value={receiver.nome}
              onChange={(e) => setReceiver({ ...receiver, nome: e.target.value })}
              className="w-full h-12 px-3 mt-1 campo text-base"
            />
          </div>
          <details className="rounded-md border bg-card/60 px-4 py-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
              <span>Documento e observações (opcional)</span>
              <span className="text-sm font-medium text-muted-foreground">
                {receiver.documento.trim() || receiver.observacoes.trim() ? "Preenchido" : "Abrir"}
              </span>
            </summary>
            <div className="space-y-3 pb-3 pt-2">
              <div>
                <label htmlFor="recebedor-documento" className="text-xs font-medium text-muted-foreground">Documento (opcional)</label>
                <input
                  id="recebedor-documento"
                  placeholder="RG ou CPF"
                  value={receiver.documento}
                  onChange={(e) => setReceiver({ ...receiver, documento: e.target.value })}
                  className="w-full h-11 px-3 mt-1 campo"
                />
              </div>
              <div>
                <label htmlFor="recebedor-observacoes" className="text-xs font-medium text-muted-foreground">Observações (opcional)</label>
                <textarea
                  id="recebedor-observacoes"
                  placeholder="Alguma observação sobre a entrega?"
                  value={receiver.observacoes}
                  onChange={(e) => setReceiver({ ...receiver, observacoes: e.target.value })}
                  className="w-full min-h-20 px-3 py-2 mt-1 campo"
                />
              </div>
            </div>
          </details>
        </div>
      )}

      {canFinish && etapa === "assinatura" && (
        <div className="order-10">
          <ConfirmacaoEntrega
            ref={confirmacaoRef}
            entregaId={entrega.id}
            onEstadoChange={setEstadoProva}
          />
        </div>
      )}

      {canFinish && etapa === "assinatura" && ocorrenciaPendente && (
        <div className="order-11 space-y-3 rounded-md border border-warning/60 bg-warning/10 p-4" role="alert">
          <p className="font-semibold">Há uma ocorrência digitada e não registrada.</p>
          <p className="break-words text-sm text-muted-foreground">
            {estadoProva.ocorrenciaTexto ? `“${estadoProva.ocorrenciaTexto}”` : "O registro ainda não foi confirmado."}
            {" "}Registre agora ou conclua sem registrar. Se concluir sem registrar, o texto fica nas observações da entrega.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={registrandoOcorrencia}
              onClick={async () => {
                setRegistrandoOcorrencia(true);
                const ok = await confirmacaoRef.current?.registrarOcorrencia();
                setRegistrandoOcorrencia(false);
                if (!ok) confirmacaoRef.current?.abrirOcorrencia();
              }}
              className="flex min-h-12 items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60"
            >
              {registrandoOcorrencia ? "Registrando ocorrência..." : "Registrar ocorrência agora"}
            </button>
            <button
              type="button"
              onClick={() => setOcorrenciaDispensadaTexto(estadoProva.ocorrenciaTexto)}
              className="flex min-h-12 items-center justify-center rounded-md border border-warning/70 bg-card px-4 font-semibold"
            >
              Concluir sem registrar ocorrência
            </button>
          </div>
        </div>
      )}

      {canFinish && etapa === "assinatura" && (
        <div className="painel order-12 space-y-2 p-3 sm:space-y-3 sm:p-5" aria-label="Resumo antes de concluir">
          <h2 className="font-semibold flex items-center gap-2">
            <IconConfirmado className="w-5 h-5 text-success" /> Confira antes de concluir
          </h2>
          <ul className="space-y-1.5 text-sm">
            <li>{receiver.nome.trim() ? <>Nome de quem recebeu: <strong>{receiver.nome.trim()}</strong></> : <span className="text-muted-foreground">Falta o nome de quem recebeu.</span>}</li>
            <li>{estadoProva.assinaturaRegistrada ? "Assinatura registrada no sistema." : estadoProva.assinaturaSalvaLocalmente ? "Assinatura salva neste aparelho. Será enviada quando a internet voltar." : "Sem assinatura registrada. Pode concluir só com o nome."}</li>
            <li>{estadoProva.fotoRegistrada ? "Foto registrada no sistema." : "Sem foto registrada. É opcional."}</li>
            {estadoProva.avisoDispensa && <li className="font-medium text-warning-foreground">{estadoProva.avisoDispensa}</li>}
            {estadoProva.ocorrenciaPendente && (
              <li className="font-medium text-warning-foreground">
                {ocorrenciaPendente ? "Ocorrência ainda não registrada." : "Ocorrência não registrada. O texto vai nas observações."}
              </li>
            )}
          </ul>
        </div>
      )}

      {/* Confirmation summary */}
      {done && entrega.entregue_at && (
        <div className="order-11 rounded-md border border-success/40 bg-success/5 p-3 sm:p-5">
          <div className="flex items-center gap-2 text-success font-semibold mb-3">
            <IconConfirmado className="w-5 h-5" /> Entrega concluída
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

      {done && <div className="order-12"><ProvaEntregaCard entrega={entrega} /></div>}

      {/* Sticky action bar */}
      {(canStart || canFinish) && (
        <div className="fixed inset-x-0 bottom-[calc(3rem+env(safe-area-inset-bottom))] z-40 order-[16] transform-gpu border-t border-border/70 bg-background/95 px-3 py-2 sm:py-3 backdrop-blur-sm md:left-20 md:bottom-4 md:border-t-0 md:bg-transparent md:backdrop-blur-none xl:left-60">
          <div className="mx-auto w-full min-w-0 max-w-2xl">
            {canStart && (
              <button onClick={onIniciar} disabled={pending}
                className="flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-md bg-primary sm:h-14 text-primary-foreground text-base font-semibold hover:bg-primary-hover disabled:opacity-60">
                {pending ? <Loader2 className="w-5 h-5 animate-spin" /> : <IconRota className="w-5 h-5" />}
                {pending ? "Iniciando rota..." : "Iniciar rota"}
              </button>
            )}
            {canFinish && etapa === "rota" && (
              <button onClick={() => setEtapa("cheguei")} disabled={pending}
                className="flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-md bg-primary sm:h-14 text-primary-foreground text-base font-semibold hover:bg-primary-hover disabled:opacity-60">
                <IconLocal className="w-5 h-5" /> Cheguei
              </button>
            )}
            {canFinish && etapa === "cheguei" && (
              <button onClick={() => setEtapa("assinatura")} disabled={pending}
                className="flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-md bg-primary sm:h-14 text-primary-foreground text-base font-semibold hover:bg-primary-hover disabled:opacity-60">
                <IconDocumento className="w-5 h-5" /> Pegar assinatura
              </button>
            )}
            {canFinish && etapa === "assinatura" && !confirmando && (
              <button
                onClick={() => setConfirmando(true)}
                disabled={pending || !receiver.nome.trim() || estadoProva.pendente || ocorrenciaPendente}
                className="flex h-12 w-full min-w-0 items-center justify-center gap-2 rounded-md bg-success sm:h-14 px-3 text-center text-base font-semibold text-success-foreground hover:opacity-90 disabled:opacity-50"
              >
                <IconConfirmado className="w-5 h-5 shrink-0" />
                {!receiver.nome.trim()
                  ? "Falta o nome do recebedor"
                  : estadoProva.pendente
                    ? "Salve a prova ou continue sem salvar"
                    : ocorrenciaPendente
                      ? "Registre a ocorrência ou dispense acima"
                      : "Concluir entrega"}
              </button>
            )}
            {canFinish && etapa === "assinatura" && confirmando && (
              <div className="space-y-3 rounded-md border bg-card p-4 shadow-sm" role="group" aria-label="Confirmar conclusão">
                <p className="font-semibold">Concluir para {receiver.nome.trim()}?</p>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  <li>{estadoProva.assinaturaRegistrada ? "Assinatura registrada." : estadoProva.assinaturaSalvaLocalmente ? "Assinatura salva no aparelho, envio pendente." : "Sem assinatura registrada."} {estadoProva.fotoRegistrada ? "Foto registrada." : "Sem foto registrada."}</li>
                  {avisoConclusao && <li className="font-medium text-warning-foreground">{avisoConclusao}</li>}
                </ul>
                <button
                  onClick={() => onConcluir(avisoConclusao)}
                  disabled={pending}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-success sm:h-14 text-base font-semibold text-success-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {pending ? <Loader2 className="w-5 h-5 animate-spin" /> : <IconConfirmado className="w-5 h-5" />}
                  {pending ? "Concluindo entrega..." : "Confirmar conclusão"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmando(false)}
                  disabled={pending}
                  className="flex min-h-11 w-full items-center justify-center rounded-md border font-semibold disabled:opacity-50"
                >
                  Voltar e conferir
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    </>
  );
}

/**
 * Evidências e pontos de GPS no detalhe (admin/loja): assinatura e foto
 * registradas pelo motorista, ocorrências e os pontos de início, posição
 * atual em rota e entrega: sem precisar imprimir para ver.
 */
function EvidenciasEGps({ entrega: e }: { entrega: EntregaRow }) {
  const {
    data: evidencias,
    isError: erroEvidencias,
    isFetching: buscandoEvidencias,
    refetch: recarregarEvidencias,
  } = useQuery({
    queryKey: ["evidencias", e.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("evidencias")
        .select("tipo, url, created_at")
        .eq("entrega_id", e.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const {
    data: ocorrencias,
    isError: erroOcorrencias,
    isFetching: buscandoOcorrencias,
    refetch: recarregarOcorrencias,
  } = useQuery({
    queryKey: ["ocorrencias", e.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ocorrencias")
        .select("numero, motivo, observacoes, status, created_at")
        .eq("entrega_id", e.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const assinatura = evidencias?.find((v) => v.tipo === "assinatura")?.url ?? e.assinatura_url;
  const foto = evidencias?.find((v) => v.tipo === "foto")?.url ?? e.foto_recebedor_url ?? e.foto_fachada_url;

  const destino = [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ");
  const pontos = [
    {
      rotulo: "Início da rota",
      descricao: "Ponto registrado quando o motorista saiu",
      lat: e.lat_inicial,
      lng: e.lng_inicial,
      quando: e.data_inicio_rota ?? e.rota_inicio_at,
    },
    ...(e.status === "em_rota"
      ? [{
        rotulo: "Posição atual do motorista",
        descricao: destino ? `A caminho de ${destino}` : "A caminho do destino informado",
        lat: e.gps_lat_atual,
        lng: e.gps_lng_atual,
        quando: e.gps_atualizado_em,
      }]
      : []),
    {
      rotulo: "Entrega",
      descricao: destino ? `Perto de ${destino}` : "Perto do destino informado",
      lat: e.lat_entrega ?? e.lat_final,
      lng: e.lng_entrega ?? e.lng_final,
      quando: e.entregue_at,
    },
  ].filter((pt) => pt.lat != null && pt.lng != null);
  const foco = pontos[pontos.length - 1];

  return (
    <div className="painel p-5">
      <h2 className="font-semibold mb-4">Evidências e GPS</h2>

      {(erroEvidencias || erroOcorrencias) && (
        <div className="mb-4">
          <EstadoErro
            compacto
            titulo="Parte das evidências não carregou"
            descricao="Assinatura, foto ou ocorrências podem existir, mas a consulta falhou. Não conclua que estão ausentes sem tentar novamente."
            onTentarNovamente={() => {
              void recarregarEvidencias();
              void recarregarOcorrencias();
            }}
            tentando={buscandoEvidencias || buscandoOcorrencias}
          />
        </div>
      )}

      {assinatura || foto ? (
        <div className="flex flex-wrap gap-5">
          {assinatura && (
            <figure className="min-w-0 max-w-full">
              <img src={assinatura} alt="Assinatura do recebedor" className="h-28 w-72 max-w-full rounded-md border bg-white object-contain" />
              <figcaption className="mt-1 text-xs text-muted-foreground">Assinatura do recebedor</figcaption>
            </figure>
          )}
          {foto && (
            <figure className="min-w-0 max-w-full">
              <img src={foto} alt="Foto de evidência da entrega" className="h-40 w-56 max-w-full rounded-md border object-cover" />
              <figcaption className="mt-1 text-xs text-muted-foreground">Foto de evidência</figcaption>
            </figure>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {erroEvidencias
            ? "Não foi possível confirmar se há assinatura e foto registradas."
            : "Assinatura e foto ainda não registradas. Elas aparecem aqui quando o motorista concluir a entrega."}
        </p>
      )}

      <div className="mt-5 border-t pt-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><IconLocal className="h-4 w-4" /> Pontos de GPS</h3>
        {pontos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum ponto de GPS registrado ainda.</p>
        ) : (
          <>
            <ul className="space-y-2 text-sm">
              {pontos.map((pt) => (
                <li key={pt.rotulo} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-48 flex-1">
                    <span className="block font-medium">{pt.rotulo}</span>
                    <span className="block text-xs leading-relaxed text-muted-foreground">
                      {pt.descricao}
                      {pt.quando ? ` · ${idadeEntrega(pt.quando)} · ${new Date(pt.quando).toLocaleString("pt-BR")}` : ""}
                    </span>
                  </span>
                  <a
                    href={`https://www.google.com/maps?q=${pt.lat},${pt.lng}`}
                    target="_blank" rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 rounded-sm border border-input bg-card px-3 text-xs font-semibold hover:bg-muted/60"
                  >
                    Abrir no mapa <ExternalLink className="h-3 w-3" />
                  </a>
                </li>
              ))}
            </ul>
            {foco && (e.status === "em_rota" && foco.rotulo === "Posição atual do motorista" ? (
                <MapaEntrega
                  titulo="Mapa do motorista e do destino"
                  origem={`${Number(foco.lat).toFixed(4)},${Number(foco.lng).toFixed(4)}`}
                  destino={[e.endereco, e.cidade, e.estado].filter(Boolean).join(", ") || null}
                  className="mt-3"
                />
              ) : (
                <MapaEntrega
                  titulo={`Mapa: ${foco.rotulo}`}
                  consulta={`${Number(foco.lat)},${Number(foco.lng)}`}
                  rotuloConsulta={foco.rotulo}
                  tipoConsulta={foco.rotulo === "Entrega" ? "destino" : "registro"}
                  className="mt-3"
                  rodape={
                    <p className="border-t px-4 py-2 text-xs text-muted-foreground">
                      {foco.descricao}
                      {foco.quando && <> · {idadeEntrega(foco.quando)} · {new Date(foco.quando).toLocaleString("pt-BR")}</>}
                    </p>
                  }
                />
              ))}
          </>
        )}
      </div>

      {ocorrencias && ocorrencias.length > 0 && (
        <div className="mt-5 border-t pt-4">
          <h3 className="mb-3 text-sm font-semibold">Ocorrências</h3>
          <ul className="space-y-2 text-sm">
            {ocorrencias.map((o) => (
              <li key={o.numero}>
                <span className="font-medium">{o.numero}</span>
                <span className="tabular-nums text-xs text-muted-foreground"> · {new Date(o.created_at).toLocaleString("pt-BR")}</span>
                <span className="block text-muted-foreground">{[o.motivo, o.observacoes].filter(Boolean).join(", ")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}


/**
 * Nota fiscal da entrega (loja/admin): a loja informa/corrige a chave
 * NF-e; "Abrir NF" copia a chave e abre o Meu Danfe. O motorista
 * não vê este card nem envia link ao cliente (LGPD: quem envia é a loja).
 */
function NotaFiscalCard({
  chaveAtual,
  salvando,
  onSalvar,
}: {
  chaveAtual: string | null;
  salvando: boolean;
  onSalvar: (chave: string | null) => Promise<unknown>;
}) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState("");

  function abrirEdicao() {
    setValor(chaveAtual ? formatarChaveNfe(chaveAtual) : "");
    setEditando(true);
  }

  async function salvar() {
    const v = validarChaveNfe(valor);
    if (!v.ok) { toast.error(v.erro); return; }
    try {
      await onSalvar(v.chave);
      toast.success(v.chave ? "Chave NF-e salva" : "Chave NF-e removida");
      setEditando(false);
    } catch {
      // erro já mostrado pelo onError da mutation
    }
  }

  return (
    <div className="painel p-5">
      <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><IconDocumento className="w-4 h-4" /> Nota fiscal (NF-e)</h3>
      {editando ? (
        <div className="space-y-3">
          <CampoChaveNfe id="chave-nfe-detalhe" value={valor} onChange={setValor} />
          <div className="flex gap-2">
            {chaveAtual && !valor.trim() ? (
              <ConfirmarAcao
                titulo="Remover a chave da NF-e?"
                descricao="A loja, o administrador e o cliente deixam de abrir esta nota pelo PDE. A entrega e o protocolo continuam existindo."
                rotuloConfirmar="Sim, remover chave"
                pendente={salvando}
                onConfirmar={() => void salvar()}
              >
                <button
                  type="button" disabled={salvando}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-destructive px-4 text-sm font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
                >
                  {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Remover chave
                </button>
              </ConfirmarAcao>
            ) : (
              <button
                type="button" onClick={salvar} disabled={salvando}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
              >
                {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar chave
              </button>
            )}
            <button
              type="button" onClick={() => setEditando(false)} disabled={salvando}
              className="h-11 campo px-4 text-sm font-medium hover:bg-muted/60 disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
          {chaveAtual && (
            <p className="text-xs text-muted-foreground">Para remover a nota desta entrega, apague a chave e salve.</p>
          )}
        </div>
      ) : chaveAtual ? (
        <div className="space-y-3">
          <ResumoNotaFiscal chave={chaveAtual} />
          <BotoesNotaFiscal chave={chaveAtual} />
          <button type="button" onClick={abrirEdicao} className="text-xs font-medium text-muted-foreground underline decoration-bronze underline-offset-4 hover:text-foreground">
            Corrigir chave
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Nenhuma chave informada. Informe a chave da NF-e para a loja, o admin e o
            cliente abrirem a nota (DANFE/XML) no Meu Danfe, sem importar PDF.
          </p>
          <button
            type="button" onClick={abrirEdicao}
            className="flex h-11 w-full items-center justify-center gap-2 campo px-4 text-sm font-medium hover:bg-muted/60"
          >
            <IconDocumento className="h-4 w-4" /> Informar chave NF-e
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Como o cliente recebe o link: a loja/admin envia pelo WhatsApp com
 * mensagem pronta (nada é enviado automaticamente: a pessoa confirma
 * no WhatsApp) ou copia o link para mandar por onde quiser.
 */
function EnviarLinkCliente({ entrega: e, lojaNome, publicLink, clienteTelefone }: { entrega: EntregaRow; lojaNome?: string | null; publicLink: string; clienteTelefone?: string | null }) {
  const [copiado, setCopiado] = useState(false);
  const digitos = (clienteTelefone ?? "").replace(/\D/g, "");
  const numeroWa = digitos.length >= 12 && digitos.startsWith("55") ? digitos : digitos.length >= 10 ? `55${digitos}` : "";
  const primeiroNome = e.cliente_nome?.trim().split(/\s+/)[0];
  const situacao =
    e.status === "em_rota"
      ? "O motorista já saiu e está a caminho. Você pode acompanhar a posição dele ao vivo neste link:"
      : ["entregue", "confirmada", "contestada"].includes(e.status)
        ? "Sua entrega foi concluída. Você pode ver os detalhes e confirmar o recebimento neste link:"
        : "Você pode acompanhar sua entrega e, quando o motorista sair, ver a posição dele ao vivo neste link:";
  const mensagem = [
    `Olá${primeiroNome ? `, ${primeiroNome}` : ""}!${lojaNome ? ` Aqui é da ${lojaNome}.` : ""}`,
    `Sobre a sua entrega ${e.protocolo} (pedido ${e.numero_pedido}):`,
    situacao,
    publicLink,
  ].join("\n");
  const waUrl = numeroWa && publicLink ? `https://wa.me/${numeroWa}?text=${encodeURIComponent(mensagem)}` : "";

  async function copiar() {
    if (!publicLink) return;
    try {
      await navigator.clipboard.writeText(publicLink);
      setCopiado(true);
      toast.success("Link copiado");
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  }

  return (
    <div className="painel p-5">
      <h3 className="font-semibold text-sm mb-3 flex items-center gap-2"><IconLocal className="w-4 h-4" /> Link do cliente</h3>
      <p className="text-xs text-muted-foreground mb-3">
        É por este link que o cliente acompanha o motorista ao vivo e confirma o recebimento.
        Envie pelo WhatsApp com a mensagem pronta ou copie e mande por onde preferir.
      </p>
      <div className="flex gap-2">
        <input readOnly value={publicLink} placeholder="Gerando link…" className="flex-1 min-w-0 h-9 px-2 rounded border bg-muted text-xs font-mono" />
        <button
          type="button" onClick={copiar} disabled={!publicLink}
          aria-label="Copiar link do cliente"
          className="h-9 w-9 shrink-0 flex items-center justify-center rounded border hover:bg-muted disabled:opacity-50"
        >
          {copiado ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
        </button>
      </div>
      {waUrl ? (
        <a
          href={waUrl} target="_blank" rel="noreferrer"
          className="mt-3 flex h-11 w-full min-w-0 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <MessageCircle className="h-4 w-4" /> Enviar link ao cliente
        </a>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          {publicLink
            ? "Sem telefone do cliente cadastrado. Copie o link acima e envie manualmente."
            : "Link ainda não disponível para esta entrega."}
        </p>
      )}
      {waUrl && (
        <button type="button" onClick={copiar} className="mt-2 w-full text-center text-xs font-medium text-muted-foreground underline decoration-bronze underline-offset-4 hover:text-foreground">
          {copiado ? "Link copiado" : "Copiar link"}
        </button>
      )}
    </div>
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
            Motorista a caminho · posição <span className="tabular-nums">{ha ?? "-"}</span>
            <span className="block text-xs text-muted-foreground">
              Destino: {[entrega.endereco, entrega.cidade].filter(Boolean).join(", ") || "endereço informado"}
            </span>
            <a
              href={`https://www.google.com/maps?q=${entrega.gps_lat_atual},${entrega.gps_lng_atual}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center gap-1 rounded-sm border border-input bg-card px-3 text-xs font-semibold hover:bg-muted/60"
            >
              Abrir posição no mapa <ExternalLink className="h-3 w-3" />
            </a>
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
    <div className={`min-w-0 ${className ?? ""}`}>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</dt>
      <dd className="texto-copiavel mt-0.5 break-words [overflow-wrap:anywhere]">{value || <span className="text-muted-foreground">-</span>}</dd>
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
