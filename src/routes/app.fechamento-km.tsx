import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { ConfirmarAcao } from "@/components/confirmar-acao";
import { AvisoDadosDesatualizados, EstadoErro } from "@/components/estado-erro";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  agruparFechamentoKm,
  dataHojeSaoPaulo,
  farolKm,
  formatarKm,
  formatarMoeda,
  gerarCsvFechamentoKm,
  KM_JORNADA_SELECT,
  type FarolKm,
  type GrupoFechamentoKm,
  type JornadaKm,
  type StatusJornadaKm,
} from "@/lib/km";

export const Route = createFileRoute("/app/fechamento-km")({
  component: FechamentoKmPage,
});

const ROTULO_STATUS: Record<StatusJornadaKm, string> = {
  aberto: "Aberto",
  pendente: "Pendente",
  aprovado: "Aprovado",
  pago: "Pago",
};

function Farol({ farol, semGps = 0 }: { farol: FarolKm; semGps?: number }) {
  const config = {
    verde: ["bg-success", "Verde"],
    amarelo: ["bg-warning", "Amarelo"],
    vermelho: ["bg-destructive", "Vermelho"],
    "sem-gps": ["bg-destructive", "Sem dados de GPS"],
  }[farol];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold">
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${config[0]}`} />
      {config[1]}{semGps > 1 ? ` (${semGps} dias)` : ""}
    </span>
  );
}

function primeiroDiaMes(): string {
  const hoje = dataHojeSaoPaulo();
  return `${hoje.slice(0, 8)}01`;
}

interface EntregaPeriodo {
  id: string;
  protocolo: string;
  numero_pedido: string | number;
  cliente_nome: string;
  status: string;
  created_at: string;
  entregue_at: string | null;
  motorista_id: string | null;
}

function FechamentoKmPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { role, loading: authLoading } = useAuth();
  const permitido = role === "admin";
  const [de, setDe] = useState(primeiroDiaMes);
  const [ate, setAte] = useState(dataHojeSaoPaulo);
  const [motoristaFiltro, setMotoristaFiltro] = useState("todos");
  const [statusFiltro, setStatusFiltro] = useState("todos");
  const [grupoAberto, setGrupoAberto] = useState<GrupoFechamentoKm | null>(null);
  const [acao, setAcao] = useState<{ jornada: JornadaKm; destino: "aprovado" | "pago" } | null>(null);

  useEffect(() => {
    if (authLoading || !role || permitido) return;
    toast.error("Fechamento de KM é só para o administrador.");
    router.navigate({ to: "/app", replace: true });
  }, [authLoading, role, permitido, router]);

  const consultaMotoristas = useQuery({
    queryKey: ["km-motoristas"],
    enabled: permitido,
    queryFn: async () => {
      const { data, error } = await supabase.from("motoristas").select("id, nome, status").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const consulta = useQuery({
    queryKey: ["km-fechamento", de, ate, motoristaFiltro, statusFiltro],
    enabled: permitido && Boolean(de && ate && de <= ate),
    queryFn: async (): Promise<JornadaKm[]> => {
      let q = supabase
        .from("km_jornadas")
        .select(`${KM_JORNADA_SELECT}, motoristas(nome)`)
        .gte("data", de)
        .lte("data", ate)
        .order("data", { ascending: false })
        .limit(2000);
      if (motoristaFiltro !== "todos") q = q.eq("motorista_id", motoristaFiltro);
      if (statusFiltro !== "todos") q = q.eq("status", statusFiltro);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as JornadaKm[];
    },
  });

  const jornadas = consulta.data ?? [];
  const grupos = useMemo(() => agruparFechamentoKm(jornadas), [jornadas]);
  const grupoAtual = grupoAberto
    ? grupos.find((g) => g.chave === grupoAberto.chave) ?? grupoAberto
    : null;

  const consultaEntregas = useQuery({
    queryKey: ["km-entregas-periodo", grupoAtual?.motoristaId, de, ate],
    enabled: permitido && Boolean(grupoAtual),
    queryFn: async (): Promise<EntregaPeriodo[]> => {
      const { data, error } = await supabase
        .from("entregas")
        .select("id, protocolo, numero_pedido, cliente_nome, status, created_at, entregue_at, motorista_id")
        .eq("motorista_id", grupoAtual!.motoristaId)
        .gte("created_at", `${de}T00:00:00-03:00`)
        .lte("created_at", `${ate}T23:59:59-03:00`)
        .order("created_at", { ascending: true })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as EntregaPeriodo[];
    },
  });

  const alterarStatus = useMutation({
    mutationFn: async ({ jornada, destino }: { jornada: JornadaKm; destino: "aprovado" | "pago" }) => {
      const { error } = await supabase.from("km_jornadas").update({ status: destino }).eq("id", jornada.id);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(vars.destino === "aprovado" ? "Jornada aprovada" : "Jornada marcada como paga");
      setAcao(null);
      qc.invalidateQueries({ queryKey: ["km-fechamento"] });
    },
    onError: () => toast.error("Não foi possível alterar o status. Nada foi alterado; tente novamente."),
  });

  const recalcular = useMutation({
    mutationFn: async (jornadaId: string) => {
      const { data, error } = await supabase.rpc("calcular_km_gps_jornada", { _jornada_id: jornadaId });
      if (error) throw error;
      return data;
    },
    onSuccess: (km) => {
      toast.success(km == null ? "Sem dados de GPS suficientes nesta jornada" : `GPS recalculado: ${formatarKm(km)}`);
      qc.invalidateQueries({ queryKey: ["km-fechamento"] });
    },
    onError: () => toast.error("Não deu para recalcular o GPS agora. Tente novamente."),
  });

  const exportar = () => {
    const blob = new Blob([gerarCsvFechamentoKm(jornadas)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fechamento-km-${de}-a-${ate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading || !permitido) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const totalPagar = grupos.reduce((soma, g) => soma + (g.valorTotal ?? 0), 0);
  const semValor = jornadas.some((j) => j.status !== "aberto" && j.valor_total == null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="micro-label">Acompanhamento</p>
          <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">Fechamento de KM</h1>
          <p className="text-sm text-muted-foreground">
            Hodômetro declarado conferido com o GPS das entregas.
          </p>
        </div>
        <button
          type="button"
          disabled={!jornadas.length}
          onClick={exportar}
          className="flex min-h-11 items-center gap-2 rounded-md border bg-card px-4 text-sm font-semibold disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Exportar CSV
        </button>
      </div>

      <section className="painel grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Filtros do fechamento">
        <label className="block">
          <span className="text-xs font-semibold text-muted-foreground">De</span>
          <input type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} className="campo mt-1 min-h-11 w-full px-3" />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-muted-foreground">Até</span>
          <input type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} className="campo mt-1 min-h-11 w-full px-3" />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-muted-foreground">Motorista</span>
          <select value={motoristaFiltro} onChange={(e) => setMotoristaFiltro(e.target.value)} className="campo mt-1 min-h-11 w-full px-3">
            <option value="todos">Todos os motoristas</option>
            {(consultaMotoristas.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-muted-foreground">Status</span>
          <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value)} className="campo mt-1 min-h-11 w-full px-3">
            <option value="todos">Todos os status</option>
            {Object.entries(ROTULO_STATUS).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
          </select>
        </label>
        {de > ate && <p className="text-sm font-medium text-destructive sm:col-span-2 xl:col-span-4">A data inicial precisa ser anterior à final.</p>}
      </section>

      {consulta.isError && !consulta.data ? (
        <EstadoErro
          titulo="Não foi possível carregar o fechamento de KM"
          descricao="Os valores foram ocultados para não mostrar zero ou total incompleto como se fosse real."
          onTentarNovamente={() => void consulta.refetch()}
          tentando={consulta.isFetching}
        />
      ) : (
        <>
          {consulta.isError && (
            <AvisoDadosDesatualizados atualizadoEm={consulta.dataUpdatedAt} onTentarNovamente={() => void consulta.refetch()} tentando={consulta.isFetching} />
          )}
          <section className="painel grid grid-cols-2 divide-x overflow-hidden md:grid-cols-4" aria-label="Resumo do fechamento">
            {[
              ["Jornadas", consulta.isLoading ? "..." : jornadas.length],
              ["KM declarado", consulta.isLoading ? "..." : formatarKm(grupos.reduce((s, g) => s + g.kmDeclarado, 0))],
              ["Sem GPS", consulta.isLoading ? "..." : grupos.reduce((s, g) => s + g.semGps, 0)],
              ["Valor no filtro", consulta.isLoading ? "..." : formatarMoeda(totalPagar)],
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="min-w-0 px-4 py-4">
                <p className="text-xs font-semibold text-muted-foreground">{rotulo}</p>
                <p className="mt-1 truncate text-2xl font-semibold tabular-nums">{valor}</p>
              </div>
            ))}
          </section>
          {semValor && (
            <p className="text-sm font-medium text-warning-foreground">
              Há jornada fechada sem valor total porque o motorista não tinha R$/km cadastrado no fechamento. Cadastre em Motoristas e aprove para aplicar o valor atual.
            </p>
          )}

          <section className="painel overflow-hidden" aria-label="Fechamento por motorista">
            <div className="@container overflow-x-hidden">
              <table className="w-full table-fixed text-sm">
                <thead className="border-b bg-muted/45 text-xs uppercase tracking-[0.08em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Motorista</th>
                    <th className="hidden w-[90px] px-3 py-3 text-right @[720px]:table-cell">Dias</th>
                    <th className="hidden w-[120px] px-3 py-3 text-right @[860px]:table-cell">KM declarado</th>
                    <th className="hidden w-[120px] px-3 py-3 text-right @[980px]:table-cell">KM GPS</th>
                    <th className="w-[170px] px-3 py-3 text-left">Divergência</th>
                    <th className="hidden w-[100px] px-3 py-3 text-right @[1120px]:table-cell">R$/km</th>
                    <th className="w-[130px] px-3 py-3 text-right">Valor</th>
                    <th className="hidden w-[110px] px-3 py-3 text-left @[640px]:table-cell">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.isLoading && (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Carregando jornadas...</td></tr>
                  )}
                  {!consulta.isLoading && grupos.map((grupo) => (
                    <tr
                      key={grupo.chave}
                      tabIndex={0}
                      role="button"
                      aria-label={`Abrir fechamento de ${grupo.motoristaNome}, ${ROTULO_STATUS[grupo.status]}`}
                      onClick={() => setGrupoAberto(grupo)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setGrupoAberto(grupo); } }}
                      className="cursor-pointer border-t transition-colors hover:bg-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
                    >
                      <td className="min-w-0 px-4 py-3">
                        <div className="truncate font-semibold">{grupo.motoristaNome}</div>
                        <div className="truncate text-xs tabular-nums text-muted-foreground">
                          {grupo.dias} {grupo.dias === 1 ? "jornada" : "jornadas"} · {formatarKm(grupo.kmDeclarado)} declarados
                        </div>
                      </td>
                      <td className="hidden px-3 py-3 text-right tabular-nums @[720px]:table-cell">{grupo.dias}</td>
                      <td className="hidden px-3 py-3 text-right tabular-nums @[860px]:table-cell">{formatarKm(grupo.kmDeclarado)}</td>
                      <td className="hidden px-3 py-3 text-right tabular-nums @[980px]:table-cell">
                        {grupo.kmGps == null ? "Sem dados de GPS" : formatarKm(grupo.kmGps)}
                      </td>
                      <td className="px-3 py-3">
                        <Farol farol={grupo.farol} semGps={grupo.semGps} />
                        <div className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                          {grupo.divergenciaPct == null ? "Sem confronto" : `${grupo.divergenciaPct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
                        </div>
                      </td>
                      <td className="hidden px-3 py-3 text-right tabular-nums @[1120px]:table-cell">
                        {grupo.valoresPorKm.length ? grupo.valoresPorKm.map((v) => formatarMoeda(v)).join(" / ") : "Sem valor"}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatarMoeda(grupo.valorTotal)}</td>
                      <td className="hidden px-3 py-3 @[640px]:table-cell">{ROTULO_STATUS[grupo.status]}</td>
                    </tr>
                  ))}
                  {!consulta.isLoading && grupos.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">Nenhuma jornada de KM neste filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <Sheet open={Boolean(grupoAtual)} onOpenChange={(aberto) => { if (!aberto) setGrupoAberto(null); }}>
        <SheetContent side="right" className="w-full overflow-y-auto bg-background p-0 sm:max-w-2xl" aria-label="Detalhe do fechamento de KM">
          <SheetHeader className="sticky top-0 z-10 border-b bg-background/95 px-5 py-4 pr-12 text-left backdrop-blur">
            <p className="micro-label">Fechamento de KM</p>
            <SheetTitle className="font-serif text-2xl font-medium">{grupoAtual?.motoristaNome ?? "Motorista"}</SheetTitle>
            <SheetDescription>
              {grupoAtual ? `${grupoAtual.dias} jornadas · ${ROTULO_STATUS[grupoAtual.status]} · ${formatarMoeda(grupoAtual.valorTotal)}` : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-5 py-5">
            {grupoAtual?.jornadas.map((jornada) => {
              const entregasDia = (consultaEntregas.data ?? []).filter((e) =>
                new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(e.created_at)) === jornada.data,
              );
              return (
                <article key={jornada.id} className="painel space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold tabular-nums">{jornada.data.split("-").reverse().join("/")}</h3>
                      <p className="text-xs text-muted-foreground">{ROTULO_STATUS[jornada.status]}</p>
                    </div>
                    <Farol farol={farolKm(jornada)} />
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                    <div><dt className="micro-label">Inicial</dt><dd className="mt-1 tabular-nums">{formatarKm(jornada.km_inicial)}</dd></div>
                    <div><dt className="micro-label">Final</dt><dd className="mt-1 tabular-nums">{formatarKm(jornada.km_final)}</dd></div>
                    <div><dt className="micro-label">Declarado</dt><dd className="mt-1 font-semibold tabular-nums">{formatarKm(jornada.km_declarado)}</dd></div>
                    <div><dt className="micro-label">GPS</dt><dd className="mt-1 tabular-nums">{jornada.km_gps_estimado == null ? "Sem dados de GPS" : formatarKm(jornada.km_gps_estimado)}</dd></div>
                    <div><dt className="micro-label">Divergência</dt><dd className="mt-1 tabular-nums">{jornada.divergencia_pct == null ? "Sem confronto" : `${jornada.divergencia_pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</dd></div>
                    <div><dt className="micro-label">Valor</dt><dd className="mt-1 font-semibold tabular-nums">{formatarMoeda(jornada.valor_total)}</dd></div>
                  </dl>
                  {jornada.observacao && <p className="text-sm text-muted-foreground">Observação: {jornada.observacao}</p>}
                  {(jornada.foto_inicial_url || jornada.foto_final_url) && (
                    <div className="grid grid-cols-2 gap-3">
                      {jornada.foto_inicial_url && (
                        <figure><img src={jornada.foto_inicial_url} alt="Foto inicial do painel" className="max-h-52 w-full rounded-md border object-contain bg-muted/40" /><figcaption className="mt-1 text-xs text-muted-foreground">Painel inicial</figcaption></figure>
                      )}
                      {jornada.foto_final_url && (
                        <figure><img src={jornada.foto_final_url} alt="Foto final do painel" className="max-h-52 w-full rounded-md border object-contain bg-muted/40" /><figcaption className="mt-1 text-xs text-muted-foreground">Painel final</figcaption></figure>
                      )}
                    </div>
                  )}
                  <div>
                    <p className="micro-label">Entregas do dia</p>
                    {consultaEntregas.isLoading ? (
                      <p className="mt-1 text-sm text-muted-foreground">Carregando entregas...</p>
                    ) : consultaEntregas.isError ? (
                      <button type="button" className="mt-1 min-h-11 text-sm font-semibold underline" onClick={() => void consultaEntregas.refetch()}>
                        Não deu para carregar. Tentar de novo
                      </button>
                    ) : entregasDia.length ? (
                      <ul className="mt-2 divide-y text-sm">
                        {entregasDia.map((entrega) => (
                          <li key={entrega.id} className="flex min-w-0 items-center justify-between gap-3 py-2">
                            <Link to="/app/entregas/$id" params={{ id: entrega.id }} className="min-w-0 truncate font-medium underline decoration-bronze underline-offset-4">
                              Pedido {entrega.numero_pedido} · {entrega.cliente_nome}
                            </Link>
                            <span className="shrink-0 text-xs capitalize text-muted-foreground">{entrega.status.replaceAll("_", " ")}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">Nenhuma entrega registrada neste dia.</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    <button
                      type="button"
                      disabled={recalcular.isPending}
                      onClick={() => recalcular.mutate(jornada.id)}
                      className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold disabled:opacity-50"
                    >
                      <RefreshCw className="h-4 w-4" /> Recalcular GPS
                    </button>
                    {jornada.status === "pendente" && (
                      <button type="button" className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" onClick={() => setAcao({ jornada, destino: "aprovado" })}>
                        Aprovar jornada
                      </button>
                    )}
                    {jornada.status === "aprovado" && (
                      <button type="button" className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" onClick={() => setAcao({ jornada, destino: "pago" })}>
                        Marcar como pago
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      <ConfirmarAcao
        aberto={acao != null}
        onAbertoChange={(aberto) => { if (!aberto) setAcao(null); }}
        titulo={acao?.destino === "aprovado" ? "Aprovar esta jornada?" : "Marcar como paga?"}
        descricao={acao
          ? `${acao.jornada.motoristas?.nome ?? "Motorista"}, ${acao.jornada.data.split("-").reverse().join("/")}, ${formatarKm(acao.jornada.km_declarado)} declarados e ${formatarMoeda(acao.jornada.valor_total)}. ${acao.destino === "aprovado" ? "Depois de aprovada, o motorista não altera mais a jornada." : "Isso registra o pagamento no fechamento."}`
          : ""}
        rotuloConfirmar={acao?.destino === "aprovado" ? "Sim, aprovar jornada" : "Sim, marcar como pago"}
        pendente={alterarStatus.isPending}
        onConfirmar={() => { if (acao) alterarStatus.mutate(acao); }}
      />
    </div>
  );
}
