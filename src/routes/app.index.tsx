import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { IconAlerta, IconLocal, IconLoja, IconNovaEntrega, IconProtocolo, IconTempo } from "@/components/icones";
import { StatusBadge } from "@/components/status-badge";
import { CardSkeletonGrid } from "@/components/loading";
import { MapaOperacao } from "@/components/mapa-operacao";
import { AvisoDadosDesatualizados, EstadoErro } from "@/components/estado-erro";
import { Skeleton } from "@/components/ui/skeleton";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ENTREGAS_SELECT_LISTA } from "@/lib/entrega-select";
import { RotaMotorista } from "@/components/rota-motorista";
import { FaixaJornadaKmPendente } from "@/components/jornada-km-motorista";
import { InstalarApp } from "@/components/instalar-app";
import { ordenarRecentesOperacao, selecionarRotaMapa } from "@/lib/mapa-recentes";
import { ROTULO_EXCECAO, resumoOperacao, type MotivoExcecao } from "@/lib/operacao-excecoes";
import { formatHa } from "@/lib/gps-ao-vivo";
import {
  FUSO_PDE,
  contarAbertasAnteriores,
  entregasDeHojeMotorista,
  instanteRelevanteHoje,
  limitesDiaSaoPaulo,
} from "@/lib/entregas-hoje";
import { STATUS_DA_ROTA } from "@/lib/rota";

export const Route = createFileRoute("/app/")({
  component: Dashboard,
});

function KPI({
  label,
  value,
  hint,
  loading,
  alert,
  marca,
}: {
  label: string;
  value: string | number;
  hint: string;
  loading?: boolean;
  alert?: boolean;
  marca?: string;
}) {
  return (
    <div className={`min-w-0 px-2.5 py-2.5 sm:px-5 sm:py-4 ${alert ? "bg-destructive/5" : ""}`}>
      <div className="flex items-center gap-1 truncate text-[11px] font-semibold leading-tight text-muted-foreground sm:gap-1.5 sm:text-xs">
        {marca && <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${marca}`} />}
        {label}
      </div>
      <div className={`mt-1 text-[22px] font-semibold leading-none tabular-nums sm:mt-1.5 sm:text-3xl ${alert ? "text-destructive" : ""}`}>
        {loading ? <Skeleton className="h-6 w-10 sm:h-8 sm:w-12" /> : value}
      </div>
      <p className="mt-1.5 hidden truncate text-xs text-muted-foreground sm:block" title={hint}>{hint}</p>
    </div>
  );
}

function formatarDataPrevista(valor?: string | null): string | null {
  if (!valor) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [ano, mes, dia] = valor.split("-").map(Number);
    return new Date(ano, mes - 1, dia).toLocaleDateString("pt-BR");
  }
  return new Date(valor).toLocaleDateString("pt-BR");
}

function Dashboard() {
  const { role, lojaId, motoristaId, loading: authLoading } = useAuth();
  const consulta = useQuery({
    queryKey: ["entregas-dash", role, lojaId, motoristaId],
    enabled: !authLoading,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((e) => e.status === "em_rota") ? 15_000 : false,
    queryFn: async () => {
      if (role === "motorista" && motoristaId) {
        // Duas buscas para a lista do dia não esconder trabalho aberto:
        // abertas de qualquer dia (Minha rota) + movimentadas hoje em
        // São Paulo (criadas, entregues, confirmadas ou contestadas).
        const { inicio, fim } = limitesDiaSaoPaulo();
        const inicioIso = inicio.toISOString();
        const fimIso = fim.toISOString();
        const filtroHoje = ["created_at", "entregue_at", "confirmado_at", "contestado_at"]
          .map((campo) => `and(${campo}.gte.${inicioIso},${campo}.lt.${fimIso})`)
          .join(",");
        const [abertas, deHoje] = await Promise.all([
          supabase
            .from("entregas")
            .select(ENTREGAS_SELECT_LISTA)
            .eq("motorista_id", motoristaId)
            .in("status", [...STATUS_DA_ROTA])
            .order("created_at", { ascending: false })
            .limit(200),
          supabase
            .from("entregas")
            .select(ENTREGAS_SELECT_LISTA)
            .eq("motorista_id", motoristaId)
            .or(filtroHoje)
            .order("created_at", { ascending: false })
            .limit(200),
        ]);
        if (abertas.error) throw abertas.error;
        if (deHoje.error) throw deHoje.error;
        const porId = new Map<string, NonNullable<typeof abertas.data>[number]>();
        for (const entrega of [...(abertas.data ?? []), ...(deHoje.data ?? [])]) {
          porId.set(entrega.id, entrega);
        }
        return [...porId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
      }

      const { data, error } = await supabase
        .from("entregas")
        .select(ENTREGAS_SELECT_LISTA)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
  const {
    data: entregas,
    isLoading,
    isError,
    isFetching,
    dataUpdatedAt,
    refetch,
  } = consulta;

  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase.channel("dash-entregas")
      .on("postgres_changes", { event: "*", schema: "public", table: "entregas" }, () => {
        qc.invalidateQueries({ queryKey: ["entregas-dash"] });
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  const list = entregas ?? [];
  const [rotaMapaId, setRotaMapaId] = useState<string | null>(null);
  const mapaRef = useRef<HTMLDivElement>(null);
  const rotaNoMapa = selecionarRotaMapa(list, rotaMapaId);
  const verNoMapa = (id: string) => {
    setRotaMapaId(id);
    if (window.innerWidth < 1024) {
      mapaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const resumo = resumoOperacao(list);
  const excecoes = resumo.excecoes;
  const contagemMotivos = excecoes.reduce<Record<MotivoExcecao, number>>((acc, item) => {
    for (const motivo of item.motivos) acc[motivo] += 1;
    return acc;
  }, { contestada: 0, atrasada: 0, sem_motorista: 0, gps_antigo: 0 });
  const detalheExcecoes = (Object.entries(contagemMotivos) as Array<[MotivoExcecao, number]>)
    .filter(([, total]) => total > 0)
    .map(([motivo, total]) => `${total} ${ROTULO_EXCECAO[motivo].toLowerCase()}`)
    .join(" · ");

  const title = role === "motorista" ? "Minhas entregas" : "Operação";
  const hoje = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const carregando = isLoading || authLoading;
  const semDadosPorErro = isError && !entregas;
  const agora = new Date();
  const recentes = role === "motorista"
    ? entregasDeHojeMotorista(list, agora).slice(0, 8)
    : ordenarRecentesOperacao(list).slice(0, 20);
  const abertasAnteriores = role === "motorista" ? contarAbertasAnteriores(list, agora) : 0;

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2 sm:gap-3 sm:pb-1">
        <div className="min-w-0">
          <p className="micro-label hidden sm:block">{hoje}</p>
          <h1 className="font-serif text-[22px] font-medium leading-tight sm:mt-1 sm:text-3xl">{title}</h1>
          {/* No celular do motorista o subtítulo fica abreviado em uma
              linha só. Na tela maior volta o texto completo. */}
          <p className="mt-0.5 truncate whitespace-nowrap text-[11px] leading-4 text-muted-foreground sm:mt-1 sm:text-sm">
            {carregando ? (
              "Carregando registros..."
            ) : semDadosPorErro ? (
              "Os dados da operação não foram carregados."
            ) : role === "motorista" ? (
              <>
                <span className="sm:hidden">Abertas + hoje</span>
                <span className="hidden sm:inline">Entregas abertas e movimentadas hoje</span>
              </>
            ) : list.length === 200 ? (
              "Últimas 200 entregas do seu alcance"
            ) : (
              `${list.length} ${list.length === 1 ? "entrega no seu alcance" : "entregas no seu alcance"}`
            )}
            {!carregando && !semDadosPorErro && dataUpdatedAt > 0 && (
              <span className="tabular-nums">
                <span className="sm:hidden">{" · "}</span>
                <span className="hidden sm:inline">{" · atualizado às "}</span>
                {new Date(dataUpdatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </p>
        </div>
        {role === "motorista" && (
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Atualizar entregas"
            title={dataUpdatedAt > 0 ? `Atualizado às ${new Date(dataUpdatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Atualizar entregas"}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground/80 transition-colors hover:bg-muted disabled:opacity-50 sm:hidden"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        )}
        {role === "loja" && (
          <Link
            to="/app/entregas/nova"
            className="flex h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary-hover hover:shadow-md"
          >
            <IconNovaEntrega className="h-4 w-4" /> Nova Entrega
          </Link>
        )}
      </div>

      {semDadosPorErro ? (
        <EstadoErro
          titulo="Não foi possível carregar a operação"
          descricao="Os indicadores, exceções, mapa e entregas foram ocultados para não mostrar números incompletos como se fossem reais."
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      ) : (
        <>
          {isError && (
            <AvisoDadosDesatualizados
              atualizadoEm={dataUpdatedAt}
              onTentarNovamente={() => void refetch()}
              tentando={isFetching}
            />
          )}

          {role === "motorista" && <FaixaJornadaKmPendente motoristaId={motoristaId} />}
          {role === "motorista" && !carregando && <RotaMotorista entregas={list} />}

          <section
            aria-label="Indicadores da operação"
            className={`painel nao-selecionavel grid divide-x overflow-hidden ${role === "motorista" ? "grid-cols-4" : "grid-cols-2 divide-y md:grid-cols-4 md:divide-y-0"}`}
          >
            <KPI
              marca="bg-bronze"
              label="Em rota"
              value={resumo.emRota}
              hint="Motoristas a caminho agora"
              loading={carregando}
            />
            <KPI
              marca="bg-muted-foreground/50"
              label={role === "motorista" ? "Aguardando" : "Aguardando saída"}
              value={resumo.aguardandoSaida}
              hint="Pendentes, preparando ou atribuídas"
              loading={carregando}
            />
            <KPI
              marca="bg-success"
              label="Entregues hoje"
              value={resumo.entreguesHoje}
              hint="Concluídas desde a meia-noite"
              loading={carregando}
            />
            <KPI
              marca="bg-destructive"
              label={role === "motorista" ? "Atenção" : "Precisam de atenção"}
              value={excecoes.length}
              hint={excecoes.length ? detalheExcecoes : "Nenhuma exceção agora"}
              alert={excecoes.length > 0}
              loading={carregando}
            />
          </section>

          {!carregando && excecoes.length > 0 && (
            <section className="painel overflow-hidden border-l-4 border-l-destructive" aria-label="Entregas que precisam de atenção">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <IconAlerta className="h-4 w-4 text-destructive" />
                  Precisam de atenção
                  <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-destructive">
                    {excecoes.length}
                  </span>
                </h2>
                <p className="text-xs text-muted-foreground">Ordem: contestadas, atrasadas, sem motorista e GPS antigo</p>
              </div>
              <div className="divide-y">
                {excecoes.slice(0, 5).map(({ entrega: e, motivos }) => {
                  const prevista = formatarDataPrevista(e.data_prevista);
                  const gpsHa = e.gps_atualizado_em
                    ? formatHa(e.gps_atualizado_em, Date.now())
                    : null;
                  return (
                    <Link
                      key={e.id}
                      to="/app/entregas/$id"
                      params={{ id: e.id }}
                      className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <span className="flex flex-wrap gap-1.5">
                        {motivos.map((motivo) => (
                          <span
                            key={motivo}
                            className="rounded-full border border-destructive/25 bg-destructive/8 px-2 py-0.5 text-xs font-semibold text-destructive"
                          >
                            {ROTULO_EXCECAO[motivo]}
                          </span>
                        ))}
                      </span>
                      <span className="min-w-48 flex-1">
                        <span className="block truncate text-sm font-medium">{e.cliente_nome}</span>
                        <span className="block truncate text-xs tabular-nums text-muted-foreground">
                          Pedido {e.numero_pedido}
                          {e.lojas?.nome_fantasia ? ` · ${e.lojas.nome_fantasia}` : ""}
                          {e.motoristas?.nome ? ` · ${e.motoristas.nome}` : " · sem motorista"}
                        </span>
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {motivos.includes("gps_antigo")
                          ? gpsHa ? `Posição ${gpsHa}` : "Sem posição recebida"
                          : prevista ? `Prevista em ${prevista}` : e.protocolo}
                      </span>
                      <span className="text-sm font-semibold underline decoration-bronze underline-offset-4">Abrir</span>
                    </Link>
                  );
                })}
              </div>
              {excecoes.length > 5 && (
                <div className="border-t px-4 py-2.5 text-right">
                  <Link to="/app/entregas" className="text-sm font-medium underline decoration-bronze underline-offset-4">
                    Ver todas as {excecoes.length} exceções em Entregas
                  </Link>
                </div>
              )}
            </section>
          )}

          {role === "motorista" && <InstalarApp />}

          <div className="grid grid-cols-1 items-start gap-3 sm:gap-5 md:grid-cols-2">
            <div ref={mapaRef} className="order-2 min-w-0 scroll-mt-16 md:order-1 md:scroll-mt-20">
              <MapaOperacao entregas={list} selecionadaId={rotaMapaId} />
            </div>

            <section
              className="painel order-1 flex min-w-0 flex-col overflow-hidden md:order-2"
              aria-label={role === "motorista" ? "Movimento de hoje" : "Entregas recentes"}
            >
              <div className="border-b px-3 py-2.5 sm:px-4 sm:py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold sm:text-base">
                      {role === "motorista" ? "Movimento de hoje" : "Entregas recentes"}
                    </h2>
                    {role === "motorista" && (
                      <p className="mt-0.5 hidden text-sm text-muted-foreground sm:block">Não concluídas primeiro · mais recentes por status</p>
                    )}
                  </div>
                  {role === "motorista" ? (
                    <Link to="/app/historico" className="flex min-h-11 items-center text-sm font-medium underline decoration-bronze underline-offset-4 hover:decoration-2 sm:min-h-0">
                      Histórico
                    </Link>
                  ) : (
                    <Link to="/app/entregas" className="text-sm font-medium underline decoration-bronze underline-offset-4 hover:decoration-2">
                      Ver todas
                    </Link>
                  )}
                </div>
                {role === "motorista" && abertasAnteriores > 0 && (
                  <p className="mt-0.5 truncate text-[13px] leading-tight text-muted-foreground sm:mt-1 sm:text-sm sm:leading-snug">
                    {abertasAnteriores} {abertasAnteriores === 1 ? "aberta de dia anterior continua" : "abertas de dias anteriores continuam"} em Minha rota.
                  </p>
                )}
              </div>
              <div className={role === "motorista" ? "space-y-2 bg-muted/25 p-2 sm:max-h-[32rem] sm:space-y-3 sm:overflow-y-auto sm:p-3" : "max-h-[26rem] divide-y overflow-y-auto"}>
                {carregando && <CardSkeletonGrid count={4} />}
                {!carregando && recentes.map((e) => {
                  const emRota = e.status === "em_rota";
                  const noMapa = emRota && rotaNoMapa?.id === e.id;
                  if (role === "motorista") {
                    const hora = new Date(instanteRelevanteHoje(e, agora) ?? e.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO_PDE });
                    return (
                      <article key={e.id} className={`overflow-hidden rounded-xl border bg-card shadow-sm sm:rounded-2xl ${noMapa ? "border-bronze/60 ring-1 ring-bronze/30" : "border-border"}`}>
                        <Link to="/app/entregas/$id" params={{ id: e.id }} className="block px-3 py-2.5 transition-colors sm:min-h-28 sm:px-4 sm:py-4 hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bronze/60" aria-label={`Abrir pedido ${e.numero_pedido} de ${e.cliente_nome}`}>
                          <div className="flex items-start justify-between gap-3">
                            <span className="inline-flex max-w-[72%] items-center gap-1 rounded-full bg-bronze/12 px-2 py-0.5 text-[11px] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-xs font-bold uppercase tracking-wide text-bronze">
                              <IconLoja className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{e.lojas?.nome_fantasia ?? "Loja não informada"}</span>
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold tabular-nums sm:text-sm text-muted-foreground">
                              <IconTempo className="h-4 w-4" /> {hora}
                            </span>
                          </div>
                          <h3 className="mt-1.5 truncate text-[17px] font-bold leading-tight sm:mt-3 sm:text-xl">{e.cliente_nome}</h3>
                          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5 sm:mt-2 sm:gap-2">
                            <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:gap-2">
                              <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[13px] sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-sm font-bold tabular-nums">
                                <IconProtocolo className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <span className="truncate">Pedido {e.numero_pedido}</span>
                              </span>
                              {e.ordem_rota ? <span className="shrink-0 whitespace-nowrap rounded-md border border-bronze/35 px-2 py-0.5 text-[13px] sm:px-2.5 sm:py-1 sm:text-sm font-bold text-bronze">Parada {e.ordem_rota}</span> : null}
                            </div>
                            <StatusBadge status={e.status} className="max-w-full shrink-0 whitespace-nowrap px-2 py-0.5 text-[13px] sm:px-3 sm:py-1 sm:text-sm" />
                          </div>
                          <p className="mt-2 flex items-start gap-1.5 border-t pt-2 text-sm leading-tight text-muted-foreground sm:mt-3 sm:gap-2 sm:pt-3 sm:text-base sm:leading-snug">
                            <IconLocal className="mt-0.5 h-4 w-4 shrink-0 text-bronze sm:h-5 sm:w-5" />
                            <span className="min-w-0 truncate">{[e.endereco, e.cidade].filter(Boolean).join(", ") || "Endereço não informado"}</span>
                          </p>
                        </Link>
                        {emRota && (
                          <div className="border-t bg-muted/25 px-3 py-1.5 sm:px-4 sm:py-2.5">
                            <button type="button" aria-pressed={noMapa} onClick={() => verNoMapa(e.id)} className={`flex min-h-11 w-full items-center justify-center rounded-lg border px-3 text-sm font-bold transition-colors ${noMapa ? "border-bronze/50 bg-bronze/15 text-bronze" : "border-border bg-card hover:bg-muted/50"}`}>
                              {noMapa ? "Mostrando no mapa" : "Ver no mapa"}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  }
                  return (
                    <div key={e.id} className={`px-4 py-4 transition-colors ${noMapa ? "bg-bronze/8 shadow-[inset_3px_0_0_var(--bronze)]" : "hover:bg-muted/40"}`}>
                      <div className="flex items-start gap-3">
                        <Link to="/app/entregas/$id" params={{ id: e.id }} className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{e.cliente_nome}</div>
                          <div className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                            {e.ordem_rota ? `Parada ${e.ordem_rota} · ` : ""}Pedido {e.numero_pedido}
                            {e.lojas?.nome_fantasia ? ` · Loja ${e.lojas.nome_fantasia}` : ""}
                            {e.motoristas?.nome ? ` · ${e.motoristas.nome}` : ""}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted-foreground">
                            {[e.endereco, e.cidade].filter(Boolean).join(", ") || "Endereço não informado"}
                          </div>
                        </Link>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <StatusBadge status={e.status} />
                          <span className="text-xs tabular-nums text-muted-foreground">{new Date(e.created_at).toLocaleDateString("pt-BR")}</span>
                          {emRota && (
                            <button type="button" aria-pressed={noMapa} onClick={() => verNoMapa(e.id)} className={`flex min-h-11 items-center justify-center rounded-sm border px-3 text-sm font-semibold transition-colors ${noMapa ? "border-bronze/50 bg-bronze/15 text-bronze" : "border-border bg-card hover:bg-muted/50"}`}>
                              {noMapa ? "No mapa" : "Ver no mapa"}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!carregando && recentes.length === 0 && (
                  <div className={role === "motorista" ? "rounded-xl border bg-card px-4 py-6 text-center sm:rounded-2xl sm:py-10" : "px-4 py-10 text-center"}>
                    <p className="text-base font-semibold">
                      {role === "motorista" ? "Nenhum movimento hoje." : "Nenhuma entrega registrada."}
                    </p>
                    <p className="mt-1 text-base text-muted-foreground">
                      {role === "motorista"
                        ? "As concluídas de dias anteriores ficam no Histórico."
                        : role === "loja"
                          ? "Crie a primeira entrega para ela aparecer aqui."
                          : "Quando uma entrega entrar no seu alcance, ela aparece aqui."}
                    </p>
                    {role === "motorista" && (
                      <Link
                        to="/app/historico"
                        className="mt-4 inline-flex min-h-11 items-center rounded-md border px-4 text-sm font-semibold hover:bg-muted/60"
                      >
                        Abrir Histórico
                      </Link>
                    )}
                    {role === "loja" && (
                      <Link
                        to="/app/entregas/nova"
                        className="mt-4 inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
                      >
                        Nova Entrega
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
