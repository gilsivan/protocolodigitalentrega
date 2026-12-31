import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { IconNovaEntrega } from "@/components/icones";
import { StatusBadge } from "@/components/status-badge";
import { CardSkeletonGrid } from "@/components/loading";
import { MapaOperacao } from "@/components/mapa-operacao";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ENTREGAS_SELECT_LISTA } from "@/lib/entrega-select";
import { RotaMotorista } from "@/components/rota-motorista";
import { InstalarApp } from "@/components/instalar-app";
import { ordenarPorRota } from "@/lib/rota";
import { ordenarRecentesOperacao, selecionarRotaMapa } from "@/lib/mapa-recentes";

export const Route = createFileRoute("/app/")({
  component: Dashboard,
});

function KPI({ label, value, loading, alert, marca }: { label: string; value: string | number; loading?: boolean; alert?: boolean; marca?: string }) {
  return (
    <div className="group min-w-0 px-4 py-4 transition-colors hover:bg-muted/35 sm:px-5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        {marca && <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${marca}`} />}
        {label}
      </div>
      <div className={`mt-1.5 font-serif text-[30px] font-medium leading-none tabular-nums ${alert ? "text-destructive" : ""}`}>
        {loading ? <Skeleton className="h-7 w-12" /> : value}
      </div>
    </div>
  );
}


function Dashboard() {
  const { role, lojaId, motoristaId, loading: authLoading } = useAuth();

  const { data: entregas, isLoading } = useQuery({
    queryKey: ["entregas-dash", role, lojaId, motoristaId],
    enabled: !authLoading,
    // Realtime invalida na hora; polling curto é só rede de segurança
    // enquanto há rota ativa (posição do motorista mexendo no mapa).
    refetchInterval: (query) =>
      (query.state.data ?? []).some((e) => e.status === "em_rota") ? 15_000 : false,
    queryFn: async () => {
      let q = supabase.from("entregas").select(ENTREGAS_SELECT_LISTA).order("created_at", { ascending: false });
      if (role === "motorista" && motoristaId) q = q.eq("motorista_id", motoristaId);
      const { data, error } = await q.limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase.channel("dash-entregas")
      .on("postgres_changes", { event: "*", schema: "public", table: "entregas" }, () => {
        qc.invalidateQueries({ queryKey: ["entregas-dash"] });
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  const list = entregas ?? [];

  // Rota exibida no mapa da operação: escolhida pelo botão
  // "Ver no mapa" nas Entregas recentes. Sem escolha, vale a
  // primeira em rota; se a escolhida sair de rota, cai para a
  // próxima (selecionarRotaMapa). No celular, onde o mapa fica
  // acima das recentes, a tela rola até ele ao trocar.
  const [rotaMapaId, setRotaMapaId] = useState<string | null>(null);
  const mapaRef = useRef<HTMLDivElement>(null);
  const rotaNoMapa = selecionarRotaMapa(list, rotaMapaId);
  const verNoMapa = (id: string) => {
    setRotaMapaId(id);
    if (window.innerWidth < 1024) {
      mapaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  const kpis = {
    total: list.length,
    pendentes: list.filter((e) => e.status === "pendente").length,
    em_rota: list.filter((e) => e.status === "em_rota").length,
    entregues: list.filter((e) => ["entregue", "confirmada"].includes(e.status)).length,
    confirmadas: list.filter((e) => e.status === "confirmada").length,
    contestadas: list.filter((e) => e.status === "contestada").length,
    km: list.reduce((s, e) => s + (Number(e.km_total) || 0), 0),
  };
  const taxa = kpis.entregues > 0 ? Math.round((kpis.confirmadas / kpis.entregues) * 100) : 0;

  const title = role === "motorista" ? "Minhas entregas" : "Operação";
  const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <p className="micro-label">{hoje}</p>
          <h1 className="mt-1 font-serif text-[30px] font-medium leading-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading || authLoading ? "Carregando registros…" : `${list.length} ${list.length === 1 ? "entrega no recorte atual" : "entregas no recorte atual"}`}
          </p>
        </div>
        {role === "loja" && (
          <Link to="/app/entregas/nova" className="flex h-11 items-center gap-2 rounded-[11px] bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary-hover hover:shadow-md">
            <IconNovaEntrega className="w-4 h-4" /> Nova Entrega
          </Link>
        )}
      </div>

      <section aria-label="Indicadores da operação" className="painel grid grid-cols-2 divide-x divide-y overflow-hidden md:grid-cols-4 md:divide-y-0 [&>*:nth-child(n+5)]:md:border-t">
        <KPI label="Total" value={kpis.total} loading={isLoading || authLoading} />
        <KPI marca="bg-muted-foreground/50" label="Pendentes" value={kpis.pendentes} loading={isLoading || authLoading} />
        <KPI marca="bg-bronze" label="Em rota" value={kpis.em_rota} loading={isLoading || authLoading} />
        <KPI marca="bg-success" label="Entregues" value={kpis.entregues} loading={isLoading || authLoading} />
        <KPI marca="bg-success" label="Confirmadas" value={kpis.confirmadas} loading={isLoading || authLoading} />
        <KPI marca="bg-destructive" label="Contestadas" value={kpis.contestadas} alert={kpis.contestadas > 0} loading={isLoading || authLoading} />
        <KPI label="Taxa de confirmação" value={`${taxa}%`} loading={isLoading || authLoading} />
        <KPI label="Km registrados" value={kpis.km.toFixed(1)} loading={isLoading || authLoading} />
      </section>

      {role === "motorista" && <RotaMotorista entregas={list} />}
      {role === "motorista" && <InstalarApp />}

      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div ref={mapaRef} className="min-w-0 scroll-mt-4 [&>section]:h-full">
          <MapaOperacao entregas={list} selecionadaId={rotaMapaId} />
        </div>

        <section className="painel flex min-w-0 flex-col overflow-hidden" aria-label="Entregas recentes">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Entregas recentes</h2>
            <Link to="/app/entregas" className="text-[13px] font-medium underline decoration-bronze underline-offset-4 hover:decoration-2">Ver todas</Link>
          </div>
          <div className="max-h-[32rem] divide-y overflow-y-auto">
            {(isLoading || authLoading) && <CardSkeletonGrid count={4} />}
            {!isLoading && !authLoading && (role === "motorista" ? ordenarPorRota(list).slice(0, 8) : ordenarRecentesOperacao(list)).map((e) => {
              const emRota = e.status === "em_rota";
              const noMapa = emRota && rotaNoMapa?.id === e.id;
              return (
                <div
                  key={e.id}
                  className={`px-4 py-3.5 transition-colors ${noMapa ? "bg-bronze/8 shadow-[inset_3px_0_0_var(--bronze)]" : "hover:bg-muted/40"}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link to="/app/entregas/$id" params={{ id: e.id }} className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{e.cliente_nome}</div>
                      <div className="text-xs text-muted-foreground mt-0.5 truncate">
                        {e.ordem_rota ? `Parada ${e.ordem_rota} · ` : ""}Pedido {e.numero_pedido} • <span className="font-mono">{e.protocolo}</span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 truncate">
                        {[e.endereco, e.cidade].filter(Boolean).join(", ") || "-"}
                      </div>
                    </Link>
                    <div className="text-right shrink-0 space-y-1">
                      <StatusBadge status={e.status} />
                      <div className="text-[11px] text-muted-foreground">
                        {new Date(e.created_at).toLocaleDateString("pt-BR")}
                      </div>
                    </div>
                  </div>
                  {emRota && (
                    <button
                      type="button"
                      aria-pressed={noMapa}
                      onClick={() => verNoMapa(e.id)}
                      className={`mt-2.5 flex min-h-11 w-full items-center justify-center rounded-[11px] border px-3 text-[13px] font-medium transition-colors ${
                        noMapa
                          ? "border-bronze/50 bg-bronze/15 text-bronze"
                          : "border-border bg-card hover:bg-muted/50"
                      }`}
                    >
                      {noMapa ? "No mapa" : "Ver no mapa"}
                    </button>
                  )}
                </div>
              );
            })}
            {!isLoading && !authLoading && list.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">Nenhuma entrega registrada.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
