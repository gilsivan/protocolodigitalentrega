import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { agrupar, compararMetrica, filtrarPeriodo, filtrarPeriodoAnterior, gerarCsv, resumoRelatorio, type PeriodoRelatorio } from "@/lib/relatorios";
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
  const listaAnterior = filtrarPeriodoAnterior(todas, periodo);
  const idsAnterior = new Set((listaAnterior ?? []).map((e) => e.id));
  const ocorrenciasAnterior = listaAnterior
    ? (ocorrencias ?? []).filter((o) => idsAnterior.has(o.entrega_id)).length
    : null;
  const resumo = resumoRelatorio(list, ocorrenciasPeriodo);
  const resumoAnterior = listaAnterior
    ? resumoRelatorio(listaAnterior, ocorrenciasAnterior ?? 0)
    : null;
  const periodoBusca = periodo === "tudo" ? undefined : periodo;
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
          <h1 className="font-serif text-3xl font-medium leading-tight">Relatórios</h1>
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
        <h1 className="font-serif text-3xl font-medium leading-tight">Relatórios</h1>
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
            className={`h-10 rounded-md px-4 text-sm font-medium ${periodo === valor ? "bg-primary text-primary-foreground" : "campo hover:bg-muted/60"}`}>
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

      <section aria-label="Indicadores" className="painel grid grid-cols-2 divide-x divide-y overflow-hidden md:grid-cols-4">
        <Kpi label="Total" value={total} hint="entregas criadas no período" comparacao={compararMetrica(total, resumoAnterior?.total)} busca={{ periodo: periodoBusca }} />
        <Kpi label="Entregues" value={entregues} hint="entregue ou confirmada pelo cliente" comparacao={compararMetrica(entregues, resumoAnterior?.entregues)} sentidoBom="subir" busca={{ periodo: periodoBusca, status: "entregue" }} />
        <Kpi label="Contestadas" value={contestadas} alert={contestadas > 0} hint="cliente contestou o recebimento" comparacao={compararMetrica(contestadas, resumoAnterior?.contestadas)} sentidoBom="descer" busca={{ periodo: periodoBusca, status: "contestada" }} />
        <Kpi label="Taxa de confirmação" value={`${taxaConf}%`} hint={`${confirmadas} de ${entregues} entregues confirmadas pelo cliente`} comparacao={compararMetrica(taxaConf, resumoAnterior?.taxaConfirmacao)} sentidoBom="subir" busca={{ periodo: periodoBusca, status: "confirmada" }} />
        <Kpi label="No prazo" value={resumo.noPrazo} hint="entregues até a data prevista" comparacao={compararMetrica(resumo.noPrazo, resumoAnterior?.noPrazo)} sentidoBom="subir" busca={{ periodo: periodoBusca }} />
        <Kpi label="Atrasadas" value={resumo.atrasadas} alert={resumo.atrasadas > 0} hint="entregues depois do previsto ou vencidas em aberto" comparacao={compararMetrica(resumo.atrasadas, resumoAnterior?.atrasadas)} sentidoBom="descer" busca={{ periodo: periodoBusca }} />
        <Kpi label="Tempo médio de rota" value={formatDuration(tempoMedio)} hint="média das entregas concluídas com tempo registrado" comparacao={compararMetrica(Math.round(tempoMedio / 60), resumoAnterior ? Math.round(resumoAnterior.tempoMedioSegundos / 60) : null)} comparacaoUnidade="min" sentidoBom="descer" busca={{ periodo: periodoBusca }} />
        <Kpi label="Ocorrências" value={resumo.ocorrencias} alert={resumo.ocorrencias > 0} hint="registradas nas entregas do período" comparacao={compararMetrica(resumo.ocorrencias, resumoAnterior?.ocorrencias)} sentidoBom="descer" busca={{ periodo: periodoBusca }} />
        <Kpi label="Pendentes" value={pendentes} hint="aguardando saída, com ou sem motorista" comparacao={compararMetrica(pendentes, resumoAnterior?.pendentes)} busca={{ periodo: periodoBusca, status: "pendente" }} />
        <Kpi label="Em rota" value={emRota} hint="motorista saiu e ainda não concluiu" comparacao={compararMetrica(emRota, resumoAnterior?.emRota)} busca={{ periodo: periodoBusca, status: "em_rota" }} />
        <Kpi label="Confirmadas" value={confirmadas} hint="recebimento confirmado pelo link do cliente" comparacao={compararMetrica(confirmadas, resumoAnterior?.confirmadas)} sentidoBom="subir" busca={{ periodo: periodoBusca, status: "confirmada" }} />
        <Kpi label="Sem data prevista" value={resumo.semPrazo} hint="não entram na conta de prazo" comparacao={compararMetrica(resumo.semPrazo, resumoAnterior?.semPrazo)} sentidoBom="descer" busca={{ periodo: periodoBusca }} />
      </section>

      <details className="painel p-5">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Como cada métrica é calculada</summary>
        <dl className="mt-2 grid gap-3 text-sm leading-relaxed text-muted-foreground md:grid-cols-2">
          <div><dt className="font-semibold text-foreground">Período</dt><dd>Usa a data de criação da entrega. A comparação usa o período imediatamente anterior, com a mesma duração. Em Tudo, não há comparação.</dd></div>
          <div><dt className="font-semibold text-foreground">Entregues e confirmação</dt><dd>Entregues soma os status entregue e confirmada. A taxa divide confirmadas por entregues.</dd></div>
          <div><dt className="font-semibold text-foreground">Prazo</dt><dd>No prazo compara a data de entrega com a data prevista. Atrasada inclui entrega depois do previsto e entrega aberta vencida.</dd></div>
          <div><dt className="font-semibold text-foreground">Tempo médio</dt><dd>Usa somente entregas concluídas com tempo de rota registrado; entregas sem esse dado não entram na média.</dd></div>
          <div><dt className="font-semibold text-foreground">Ocorrências</dt><dd>Conta ocorrências ligadas às entregas criadas no período selecionado.</dd></div>
          <div><dt className="font-semibold text-foreground">Aprofundar</dt><dd>Toque em um indicador ou grupo para abrir Entregas já filtrada. Alguns indicadores abrem o período inteiro porque a tabela não tem filtro específico de prazo ou ocorrência.</dd></div>
        </dl>
      </details>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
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
                <div className="text-xs font-medium">{d.value}</div>
                <div className="relative flex w-full flex-1 items-end overflow-hidden rounded-t-lg bg-muted/60">
                  <div className="w-full rounded-t-lg bg-primary transition-all duration-500" style={{ height: `${(d.value / maxDia) * 100}%` }} />
                </div>
                <div className="text-xs text-muted-foreground uppercase">{d.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <TabelaGrupo titulo="Por motorista" linhas={porMotorista} tipo="motorista" periodo={periodoBusca} />
        <TabelaGrupo titulo="Por loja" linhas={porLoja} tipo="loja" periodo={periodoBusca} />
      </div>
    </div>
  );
}

function TabelaGrupo({ titulo, linhas, tipo, periodo }: { titulo: string; linhas: ReturnType<typeof agrupar>; tipo: "motorista" | "loja"; periodo?: "hoje" | "7d" | "30d" }) {
  const max = Math.max(1, ...linhas.map((l) => l.total));
  return (
    <section className="painel min-w-0 overflow-hidden">
      <h2 className="border-b px-5 py-4 text-sm font-semibold">{titulo}</h2>
      {linhas.length === 0 ? (
        <p className="px-5 py-8 text-sm text-muted-foreground">Nenhuma entrega no período.</p>
      ) : (
        <div className="divide-y">
          {linhas.map((l) => (
            <Link
              key={l.id ?? l.nome}
              to="/app/entregas"
              search={tipo === "motorista"
                ? { periodo, motorista: l.id ?? "__sem__" }
                : { periodo, loja: l.id ?? undefined }}
              className="block px-5 py-3 transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
              aria-label={`Ver entregas de ${l.nome}`}
            >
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
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function Kpi({
  label,
  value,
  hint,
  alert,
  comparacao,
  comparacaoUnidade,
  sentidoBom,
  busca,
}: {
  label: string;
  value: string | number;
  hint?: string;
  alert?: boolean;
  comparacao?: ReturnType<typeof compararMetrica>;
  comparacaoUnidade?: string;
  sentidoBom?: "subir" | "descer";
  busca: { periodo?: "hoje" | "7d" | "30d"; status?: string };
}) {
  const favoravel = comparacao && sentidoBom
    ? sentidoBom === "subir" ? comparacao.diferenca > 0 : comparacao.diferenca < 0
    : null;
  const desfavoravel = comparacao && sentidoBom
    ? sentidoBom === "subir" ? comparacao.diferenca < 0 : comparacao.diferenca > 0
    : null;
  const rotuloComparacao = comparacao
    ? comparacaoUnidade && comparacao.diferenca !== 0
      ? `${comparacao.diferenca > 0 ? "+" : ""}${comparacao.diferenca} ${comparacaoUnidade} vs. período anterior`
      : comparacao.rotulo
    : null;

  return (
    <Link
      to="/app/entregas"
      search={busca}
      className="nao-selecionavel block min-w-0 px-4 py-4 transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 sm:px-5"
      aria-label={`Aprofundar indicador ${label}`}
    >
      <div className="micro-label truncate">{label}</div>
      <div className={`mt-1.5 font-serif text-3xl font-medium leading-none tabular-nums ${alert ? "text-destructive" : ""}`}>{value}</div>
      {hint && <div className="mt-1.5 text-xs leading-snug text-muted-foreground">{hint}</div>}
      {rotuloComparacao && (
        <div className={`mt-1 text-xs font-medium tabular-nums ${favoravel ? "text-success" : desfavoravel ? "text-destructive" : "text-muted-foreground"}`}>
          {rotuloComparacao}
        </div>
      )}
    </Link>
  );
}
