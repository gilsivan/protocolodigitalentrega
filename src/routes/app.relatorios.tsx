import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { agrupar, filtrarPeriodo, gerarCsv, resumoRelatorio, type PeriodoRelatorio } from "@/lib/relatorios";
import { AvisoDadosDesatualizados, EstadoErro } from "@/components/estado-erro";


export const Route = createFileRoute("/app/relatorios")({
  component: Relatorios,
});

function formatDuration(seconds: number): string {
  if (!seconds) return "-";
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}min` : `${h}h`;
}

function Relatorios() {
  const router = useRouter();
  const { role, lojaId, loading: authLoading } = useAuth();
  // Relatórios são da loja e do administrador. Motorista não entra nem
  // pela URL direta: volta para Pendentes com o aviso na tela.
  const permitido = role === "admin" || role === "loja";
  useEffect(() => {
    if (authLoading || !role || permitido) return;
    toast.error("Relatórios são só para a loja e o administrador.");
    router.navigate({ to: "/app", replace: true });
  }, [authLoading, role, permitido, router]);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("30d");

  const consultaEntregas = useQuery({
    queryKey: ["relatorios", role, lojaId],
    enabled: !authLoading && permitido,
    queryFn: async () => {
      let q = supabase.from("entregas").select("id, protocolo, numero_pedido, cliente_nome, status, created_at, entregue_at, data_prevista, tempo_conclusao_segundos, motorista_id, loja_id, lojas(nome_fantasia), motoristas(nome)").order("created_at", { ascending: false });
      if (role === "loja" && lojaId) q = q.eq("loja_id", lojaId);
      const { data, error } = await q.limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });

  const consultaOcorrencias = useQuery({
    queryKey: ["relatorios-ocorrencias", role, lojaId],
    enabled: !authLoading && permitido,
    queryFn: async () => {
      const { data, error } = await supabase.from("ocorrencias").select("id, entrega_id, created_at").limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });

  const {
    data: entregas,
    isLoading,
    isError: erroEntregas,
    isFetching: buscandoEntregas,
    dataUpdatedAt,
    refetch: recarregarEntregas,
  } = consultaEntregas;
  const {
    data: ocorrencias,
    isLoading: carregandoOcorrencias,
    isError: erroOcorrencias,
    isFetching: buscandoOcorrencias,
    refetch: recarregarOcorrencias,
  } = consultaOcorrencias;

  const todas = entregas ?? [];
  const list = useMemo(() => filtrarPeriodo(todas, periodo), [todas, periodo]);
  const idsPeriodo = useMemo(() => new Set(list.map((e) => e.id)), [list]);
  const ocorrenciasPeriodo = (ocorrencias ?? []).filter((o) => idsPeriodo.has(o.entrega_id)).length;
  const resumo = resumoRelatorio(list, ocorrenciasPeriodo);
  const porMotorista = agrupar(list, "motorista");
  const porLoja = agrupar(list, "loja");
  const total = resumo.total;
  const entregues = resumo.entregues;
  const confirmadas = resumo.confirmadas;
  const contestadas = resumo.contestadas;
  const pendentes = resumo.pendentes;
  const emRota = resumo.emRota;
  const taxaConf = resumo.taxaConfirmacao;

  const tempoMedio = resumo.tempoMedioSegundos;

  // Status distribution for bar chart
  const distribuicao = [
    { label: "Pendentes", value: pendentes, color: "bg-warning" },
    { label: "Em Rota", value: emRota, color: "bg-primary" },
    { label: "Entregues", value: entregues, color: "bg-success" },
    { label: "Contestadas", value: contestadas, color: "bg-destructive" },
  ];
  const max = Math.max(1, ...distribuicao.map((d) => d.value));

  // Últimos 7 dias, agrupados pela data local de criação.
  // (Comparar a string UTC de created_at com a data local jogava entregas
  // criadas à noite para o dia seguinte e zerava o gráfico.)
  const chaveLocal = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const porDia = new Map<string, number>();
  for (const e of list) {
    if (!e.created_at) continue;
    const chave = chaveLocal(new Date(e.created_at));
    porDia.set(chave, (porDia.get(chave) ?? 0) + 1);
  }
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const dias = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(hoje); d.setDate(d.getDate() - (6 - i));
    return {
      label: d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }),
      value: porDia.get(chaveLocal(d)) ?? 0,
    };
  });
  const maxDia = Math.max(1, ...dias.map(d => d.value));

  if (authLoading || !permitido || isLoading || carregandoOcorrencias) {
    return <div className="text-sm text-muted-foreground" aria-busy="true">Carregando relatórios...</div>;
  }

  if ((erroEntregas && !entregas) || (erroOcorrencias && !ocorrencias)) {
    return (
      <div className="space-y-5">
        <div className="pb-1">
          <p className="micro-label">Indicadores</p>
          <h1 className="font-serif text-[30px] font-medium leading-tight">Relatórios</h1>
        </div>
        <EstadoErro
          titulo="Não foi possível carregar os relatórios"
          descricao="Os indicadores foram ocultados porque uma das consultas falhou. Mostrar zeros aqui passaria uma informação falsa sobre a operação."
          onTentarNovamente={() => {
            void recarregarEntregas();
            void recarregarOcorrencias();
          }}
          tentando={buscandoEntregas || buscandoOcorrencias}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="pb-1">
        <p className="micro-label">Indicadores</p>
        <h1 className="font-serif text-[30px] font-medium leading-tight">Relatórios</h1>
        <p className="mt-1 text-sm text-muted-foreground">Estatísticas operacionais {role === "loja" ? "da sua loja" : "gerais"}, pela data em que a entrega foi criada.</p>
      </div>

      {(erroEntregas || erroOcorrencias) && (
        <AvisoDadosDesatualizados
          atualizadoEm={dataUpdatedAt}
          onTentarNovamente={() => {
            void recarregarEntregas();
            void recarregarOcorrencias();
          }}
          tentando={buscandoEntregas || buscandoOcorrencias}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {([["hoje", "Hoje"], ["7d", "7 dias"], ["30d", "30 dias"], ["tudo", "Tudo"]] as const).map(([valor, rotulo]) => (
          <button key={valor} type="button" onClick={() => setPeriodo(valor)} aria-pressed={periodo === valor}
            className={`h-10 rounded-[10px] px-4 text-sm font-medium ${periodo === valor ? "bg-primary text-primary-foreground" : "campo hover:bg-muted/60"}`}>
            {rotulo}
          </button>
        ))}
        <button type="button" disabled={list.length === 0} onClick={() => {
          const blob = new Blob([gerarCsv(list)], { type: "text/csv;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `pde-entregas-${periodo}.csv`;
          a.click();
          URL.revokeObjectURL(url);
        }} className="ml-auto flex h-10 items-center campo px-4 text-sm font-medium hover:bg-muted/60 disabled:opacity-50">
          Exportar CSV para Excel
        </button>
      </div>

      <section aria-label="Indicadores" className="painel grid grid-cols-2 divide-x divide-y overflow-hidden md:grid-cols-4 md:divide-y-0">
        <Kpi label="Total" value={total} />
        <Kpi label="Entregues" value={entregues} />
        <Kpi label="Contestadas" value={contestadas} alert={contestadas > 0} />
        <Kpi label="Taxa de confirmação" value={`${taxaConf}%`} hint={`${confirmadas} de ${entregues} entregues confirmadas pelo cliente`} />
        <Kpi label="No prazo" value={resumo.noPrazo} hint="entregues até a data prevista" />
        <Kpi label="Atrasadas" value={resumo.atrasadas} alert={resumo.atrasadas > 0} hint="entregues depois do previsto ou vencidas em aberto" />
        <Kpi label="Tempo médio de rota" value={formatDuration(tempoMedio)} />
        <Kpi label="Ocorrências" value={resumo.ocorrencias} alert={resumo.ocorrencias > 0} hint="registradas nas entregas do período" />
        <Kpi label="Pendentes" value={pendentes} />
        <Kpi label="Em rota" value={emRota} />
        <Kpi label="Confirmadas" value={confirmadas} hint="pelo link do cliente" />
        <Kpi label="Sem data prevista" value={resumo.semPrazo} hint="não entram na conta de prazo" />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="painel min-w-0 p-5">
          <h2 className="mb-4 text-sm font-semibold">Distribuição por status</h2>
          <div className="space-y-3">
            {distribuicao.map((d) => (
              <div key={d.label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="min-w-0 truncate text-muted-foreground">{d.label}</span>
                  <span className="font-medium">{d.value}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className={`h-full rounded-full transition-all duration-500 ${d.color}`} style={{ width: `${(d.value / max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="painel min-w-0 p-5">
          <h2 className="mb-4 text-sm font-semibold">Entregas criadas nos últimos 7 dias</h2>
          <div className="flex items-end gap-2 h-40">
            {dias.map((d) => (
              <div key={d.label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <div className="text-[11px] font-medium">{d.value}</div>
                <div className="relative flex w-full flex-1 items-end overflow-hidden rounded-t-lg bg-muted/60">
                  <div className="w-full rounded-t-lg bg-primary transition-all duration-500" style={{ height: `${(d.value / maxDia) * 100}%` }} />
                </div>
                <div className="text-[10px] text-muted-foreground uppercase">{d.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TabelaGrupo titulo="Por motorista" linhas={porMotorista} />
        <TabelaGrupo titulo="Por loja" linhas={porLoja} />
      </div>
    </div>
  );
}

function TabelaGrupo({ titulo, linhas }: { titulo: string; linhas: ReturnType<typeof agrupar> }) {
  const max = Math.max(1, ...linhas.map((l) => l.total));
  return (
    <section className="painel min-w-0 overflow-hidden">
      <h2 className="border-b px-5 py-4 text-sm font-semibold">{titulo}</h2>
      {linhas.length === 0 ? (
        <p className="px-5 py-8 text-sm text-muted-foreground">Nenhuma entrega no período.</p>
      ) : (
        <div className="divide-y">
          {linhas.map((l) => (
            <div key={l.nome} className="px-5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <strong className="min-w-0 truncate">{l.nome}</strong>
                <span className="tabular-nums text-muted-foreground">{l.entregues} de {l.total} entregues</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-bronze" style={{ width: `${(l.total / max) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {l.atrasadas} {l.atrasadas === 1 ? "atrasada" : "atrasadas"} · tempo médio {formatDuration(l.tempoMedioSegundos)}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Kpi({ label, value, hint, alert }: { label: string; value: string | number; hint?: string; alert?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-4 transition-colors hover:bg-muted/35 sm:px-5">
      <div className="micro-label truncate">{label}</div>
      <div className={`mt-1.5 font-serif text-[30px] font-medium leading-none tabular-nums ${alert ? "text-destructive" : ""}`}>{value}</div>
      {hint && <div className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{hint}</div>}
    </div>
  );
}
