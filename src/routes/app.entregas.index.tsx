import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { ENTREGAS_SELECT_LISTA } from "@/lib/entrega-select";
import {
  frescorGps,
  idadeEntrega,
  inicioPeriodoEntregas,
  normalizarBuscaEntregas,
  ordenacaoServidor,
  prazoEntrega,
  STATUS_ATRIBUIVEIS_LOTE,
  STATUS_ATRIBUIVEIS_LOTE_LISTA,
  STATUS_CANCELAVEIS_LOTE,
  STATUS_CANCELAVEIS_LOTE_LISTA,
  TAMANHO_PAGINA_ENTREGAS,
  termoBuscaServidor,
  type BuscaEntregas,
  type OrdemEntregas,
  type PeriodoEntregas,
} from "@/lib/entregas-operacionais";
import { gerarCsv } from "@/lib/relatorios";
import { dispararPushEntrega } from "@/lib/push-automatico";
import { ConfirmarAcao } from "@/components/confirmar-acao";
import { EntregaDrawer } from "@/components/entrega-drawer";
import { AvisoDadosDesatualizados, EstadoErro } from "@/components/estado-erro";
import { TableSkeletonRows } from "@/components/loading";
import { StatusBadge } from "@/components/status-badge";

export const Route = createFileRoute("/app/entregas/")({
  validateSearch: (search: Record<string, unknown>): BuscaEntregas =>
    normalizarBuscaEntregas(search),
  component: EntregasPage,
});

const SEM_MOTORISTA = "__sem__";

function EntregasPage() {
  const { role, lojaId, motoristaId, loading: authLoading } = useAuth();
  const busca = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const pagina = busca.pagina ?? 1;
  const [textoBusca, setTextoBusca] = useState(busca.q ?? "");
  const [selecionadas, setSelecionadas] = useState<Map<string, LinhaEntrega>>(new Map());
  const [motoristaLote, setMotoristaLote] = useState("");
  const buscaUrlRef = useRef(busca.q ?? "");

  useEffect(() => {
    if ((busca.q ?? "") !== buscaUrlRef.current) {
      buscaUrlRef.current = busca.q ?? "";
      setTextoBusca(busca.q ?? "");
    }
  }, [busca.q]);

  useEffect(() => {
    const termo = textoBusca.trim();
    if (termo === (busca.q ?? "")) return;
    const timer = window.setTimeout(() => {
      buscaUrlRef.current = termo;
      void navigate({
        replace: true,
        search: (anterior) => ({
          ...anterior,
          q: termo || undefined,
          pagina: undefined,
        }),
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [textoBusca, busca.q, navigate]);

  function atualizarBusca(mudancas: Partial<BuscaEntregas>, manterPagina = false) {
    void navigate({
      search: (anterior) => ({
        ...anterior,
        ...mudancas,
        pagina: manterPagina ? mudancas.pagina : undefined,
      }),
    });
  }

  const opcoes = useQuery({
    queryKey: ["entregas-opcoes-filtro", role, lojaId],
    enabled: !authLoading,
    queryFn: async () => {
      const [lojasRes, motoristasRes] = await Promise.all([
        supabase.from("lojas").select("id, nome_fantasia, status").order("nome_fantasia"),
        supabase.from("motoristas").select("id, nome, status").order("nome"),
      ]);
      if (lojasRes.error) throw lojasRes.error;
      if (motoristasRes.error) throw motoristasRes.error;
      return {
        lojas: lojasRes.data ?? [],
        motoristas: motoristasRes.data ?? [],
      };
    },
  });

  const consulta = useQuery({
    queryKey: ["entregas-list-servidor", role, lojaId, motoristaId, busca],
    enabled: !authLoading,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const ordem = ordenacaoServidor(busca.ordem);
      let q = supabase
        .from("entregas")
        .select(ENTREGAS_SELECT_LISTA, { count: "exact" });

      if (role === "motorista" && motoristaId) q = q.eq("motorista_id", motoristaId);
      if (role === "loja" && lojaId) q = q.eq("loja_id", lojaId);
      if (busca.loja && role !== "loja") q = q.eq("loja_id", busca.loja);
      if (busca.motorista === SEM_MOTORISTA) q = q.is("motorista_id", null);
      else if (busca.motorista && role !== "motorista") q = q.eq("motorista_id", busca.motorista);
      if (busca.status) q = q.eq("status", busca.status as never);

      const desde = inicioPeriodoEntregas(busca.periodo);
      if (desde) q = q.gte("created_at", desde);

      const termo = termoBuscaServidor(busca.q);
      if (termo) {
        const filtrosTexto = [
          `protocolo.ilike.%${termo}%`,
          `cliente_nome.ilike.%${termo}%`,
          `endereco.ilike.%${termo}%`,
          `cidade.ilike.%${termo}%`,
          `chave_nfe.ilike.%${termo.replace(/\D/g, "") || termo}%`,
        ];
        if (/^\d+$/.test(termo)) filtrosTexto.push(`numero_pedido.eq.${termo}`);
        q = q.or(filtrosTexto.join(","));
      }

      const inicio = (pagina - 1) * TAMANHO_PAGINA_ENTREGAS;
      const { data, error, count } = await q
        .order(ordem.coluna, { ascending: ordem.ascending, nullsFirst: ordem.nullsFirst })
        .order("created_at", { ascending: false })
        .range(inicio, inicio + TAMANHO_PAGINA_ENTREGAS - 1);
      if (error) throw error;
      return {
        linhas: (data ?? []) as LinhaEntrega[],
        total: count ?? 0,
      };
    },
  });

  useEffect(() => {
    const ch = supabase.channel("list-entregas")
      .on("postgres_changes", { event: "*", schema: "public", table: "entregas" }, () => {
        qc.invalidateQueries({ queryKey: ["entregas-list-servidor"] });
        qc.invalidateQueries({ queryKey: ["entrega-drawer"] });
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const linhas = consulta.data?.linhas ?? [];
  const total = consulta.data?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / TAMANHO_PAGINA_ENTREGAS));

  useEffect(() => {
    if (!consulta.isLoading && total > 0 && pagina > totalPaginas) {
      void navigate({
        replace: true,
        search: (anterior) => ({
          ...anterior,
          pagina: totalPaginas > 1 ? totalPaginas : undefined,
        }),
      });
    }
  }, [consulta.isLoading, total, pagina, totalPaginas, navigate]);

  const lojas = opcoes.data?.lojas ?? [];
  const motoristas = opcoes.data?.motoristas ?? [];
  const motoristasAtivos = motoristas.filter((m) => m.status === "ativo");
  const mostrarFiltroLoja = role !== "loja";
  const mostrarFiltroMotorista = role !== "motorista";
  const podeGerenciarLote = role === "admin" || role === "loja";
  const temFiltro = Boolean(
    busca.q || busca.loja || busca.motorista || busca.status || busca.periodo || busca.ordem,
  );

  const selecionadasLista = useMemo(() => [...selecionadas.values()], [selecionadas]);
  const atribuiveis = selecionadasLista.filter((e) => STATUS_ATRIBUIVEIS_LOTE.has(e.status));
  const cancelaveis = selecionadasLista.filter((e) => STATUS_CANCELAVEIS_LOTE.has(e.status));
  const idsPagina = linhas.map((e) => e.id);
  const selecionadasNaPagina = idsPagina.filter((id) => selecionadas.has(id)).length;
  const paginaTodaSelecionada = linhas.length > 0 && selecionadasNaPagina === linhas.length;

  function limparFiltros() {
    setTextoBusca("");
    buscaUrlRef.current = "";
    void navigate({ search: {} });
  }

  function alternarSelecao(entrega: LinhaEntrega) {
    setSelecionadas((anterior) => {
      const proxima = new Map(anterior);
      if (proxima.has(entrega.id)) proxima.delete(entrega.id);
      else proxima.set(entrega.id, entrega);
      return proxima;
    });
  }

  function alternarPagina() {
    setSelecionadas((anterior) => {
      const proxima = new Map(anterior);
      if (paginaTodaSelecionada) {
        for (const entrega of linhas) proxima.delete(entrega.id);
      } else {
        for (const entrega of linhas) proxima.set(entrega.id, entrega);
      }
      return proxima;
    });
  }

  function abrirResumo(id: string) {
    void navigate({
      search: (anterior) => ({ ...anterior, entrega: id }),
    });
  }

  function exportarSelecionadas() {
    if (!selecionadasLista.length) return;
    const blob = new Blob([gerarCsv(selecionadasLista)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `entregas-selecionadas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${selecionadasLista.length} entrega(s) exportada(s) em CSV.`);
  }

  const atribuirLote = useMutation({
    mutationFn: async () => {
      if (!motoristaLote) throw new Error("Selecione um motorista.");
      const ids = atribuiveis.map((e) => e.id);
      if (!ids.length) throw new Error("Nenhuma entrega selecionada pode receber motorista agora.");
      const { data, error } = await supabase
        .from("entregas")
        .update({ motorista_id: motoristaLote, status: "motorista_atribuido" })
        .in("id", ids)
        .in("status", [...STATUS_ATRIBUIVEIS_LOTE_LISTA])
        .select("id");
      if (error) throw error;
      // Push automático de cada entrega atribuída (evento já gravado
      // no banco pelo trigger; falha aqui vira retry de pendentes).
      const resultados = await Promise.all((data ?? []).map((e) => dispararPushEntrega(e.id)));
      const semApp = resultados.filter((r) => r?.status === "sem_tokens").length;
      return { quantidade: data?.length ?? 0, semApp };
    },
    onSuccess: ({ quantidade, semApp }) => {
      toast.success(`${quantidade} entrega(s) atribuída(s).`);
      if (semApp) toast.warning("Motorista ainda sem o app cadastrado. Ele verá as entregas ao abrir o app.");
      setSelecionadas(new Map());
      setMotoristaLote("");
      qc.invalidateQueries({ queryKey: ["entregas-list-servidor"] });
      qc.invalidateQueries({ queryKey: ["entregas-dash"] });
    },
    onError: (erro: Error) => toast.error(
      erro.message.startsWith("Selecione") || erro.message.startsWith("Nenhuma")
        ? erro.message
        : "Não foi possível atribuir as entregas. Nada foi alterado; tente novamente.",
    ),
  });

  const cancelarLote = useMutation({
    mutationFn: async () => {
      const ids = cancelaveis.map((e) => e.id);
      if (!ids.length) throw new Error("Nenhuma entrega selecionada pode ser cancelada.");
      const { data, error } = await supabase
        .from("entregas")
        .update({ status: "cancelada" })
        .in("id", ids)
        .in("status", [...STATUS_CANCELAVEIS_LOTE_LISTA])
        .select("id");
      if (error) throw error;
      return data?.length ?? 0;
    },
    onSuccess: (quantidade) => {
      toast.success(`${quantidade} entrega(s) cancelada(s).`);
      setSelecionadas(new Map());
      qc.invalidateQueries({ queryKey: ["entregas-list-servidor"] });
      qc.invalidateQueries({ queryKey: ["entregas-dash"] });
    },
    onError: () => toast.error("Não foi possível cancelar as entregas. Nada foi alterado; tente novamente."),
  });

  const selectCls = "h-11 campo min-w-0 max-w-full flex-1 px-3 text-sm sm:max-w-56 sm:flex-none";
  const carregando = consulta.isLoading || authLoading;
  const semDadosPorErro = consulta.isError && !consulta.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <p className="micro-label">{role === "motorista" ? "Atribuídas a você" : "Registro operacional"}</p>
          <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">Entregas</h1>
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            {carregando
              ? "Carregando registros..."
              : semDadosPorErro
                ? "Os registros não foram carregados."
                : `${total} ${total === 1 ? "registro encontrado" : "registros encontrados"} · página ${pagina} de ${totalPaginas}`}
          </p>
        </div>
        {role === "loja" && (
          <Link to="/app/entregas/nova" className="flex h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary-hover hover:shadow-md">
            <Plus className="h-4 w-4" /> Nova Entrega
          </Link>
        )}
      </div>

      {semDadosPorErro ? (
        <EstadoErro
          titulo="Não foi possível carregar as entregas"
          descricao="A lista foi ocultada para não parecer que não existe nenhuma entrega. Tente novamente antes de criar, cancelar ou atribuir qualquer registro."
          onTentarNovamente={() => void consulta.refetch()}
          tentando={consulta.isFetching}
        />
      ) : (
        <>
          {consulta.isError && (
            <AvisoDadosDesatualizados
              atualizadoEm={consulta.dataUpdatedAt}
              onTentarNovamente={() => void consulta.refetch()}
              tentando={consulta.isFetching}
            />
          )}
          {opcoes.isError && (
            <EstadoErro
              compacto
              titulo="Filtros de loja e motorista indisponíveis"
              descricao="A tabela continua com os dados carregados, mas as opções de filtro e atribuição em lote não foram confirmadas."
              onTentarNovamente={() => void opcoes.refetch()}
              tentando={opcoes.isFetching}
            />
          )}

          <div className="painel overflow-hidden">
            <div className="flex flex-col gap-3 border-b bg-muted/30 p-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={textoBusca}
                  onChange={(e) => setTextoBusca(e.target.value)}
                  placeholder="Buscar protocolo, pedido, cliente, endereço, cidade ou chave NF-e..."
                  aria-label="Buscar entregas"
                  className="campo h-11 w-full pl-10 pr-3 focus:outline-none focus:ring-2 focus:ring-ring/60"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {mostrarFiltroLoja && (
                  <select
                    aria-label="Filtrar por loja"
                    value={busca.loja ?? ""}
                    disabled={opcoes.isLoading || opcoes.isError}
                    onChange={(e) => atualizarBusca({ loja: e.target.value || undefined })}
                    className={selectCls}
                  >
                    <option value="">Todas as lojas</option>
                    {lojas.map((loja) => (
                      <option key={loja.id} value={loja.id}>{loja.nome_fantasia}</option>
                    ))}
                  </select>
                )}
                {mostrarFiltroMotorista && (
                  <select
                    aria-label="Filtrar por motorista"
                    value={busca.motorista ?? ""}
                    disabled={opcoes.isLoading || opcoes.isError}
                    onChange={(e) => atualizarBusca({ motorista: e.target.value || undefined })}
                    className={selectCls}
                  >
                    <option value="">Todos os motoristas</option>
                    {motoristas.map((motorista) => (
                      <option key={motorista.id} value={motorista.id}>{motorista.nome}</option>
                    ))}
                    <option value={SEM_MOTORISTA}>Sem motorista</option>
                  </select>
                )}
                <select
                  aria-label="Filtrar por status"
                  value={busca.status ?? ""}
                  onChange={(e) => atualizarBusca({ status: e.target.value || undefined })}
                  className={selectCls}
                >
                  <option value="">Todos os status</option>
                  <option value="pendente">Pendente</option>
                  <option value="motorista_atribuido">Motorista Atribuído</option>
                  <option value="em_preparacao">Em Preparação</option>
                  <option value="em_rota">Em Rota</option>
                  <option value="entregue">Entregue</option>
                  <option value="confirmada">Confirmada</option>
                  <option value="contestada">Contestada</option>
                  <option value="cancelada">Cancelada</option>
                </select>
                <select
                  aria-label="Filtrar por período"
                  value={busca.periodo ?? ""}
                  onChange={(e) => atualizarBusca({ periodo: (e.target.value || undefined) as PeriodoEntregas | undefined })}
                  className={selectCls}
                >
                  <option value="">Todo o período</option>
                  <option value="hoje">Hoje</option>
                  <option value="7d">Últimos 7 dias</option>
                  <option value="30d">Últimos 30 dias</option>
                </select>
                <select
                  aria-label="Ordenar entregas"
                  value={busca.ordem ?? "recentes"}
                  onChange={(e) => atualizarBusca({ ordem: e.target.value === "recentes" ? undefined : e.target.value as OrdemEntregas })}
                  className={selectCls}
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="antigas">Mais antigas</option>
                  <option value="prazo">Prazo mais próximo</option>
                  <option value="cliente">Cliente A-Z</option>
                  <option value="status">Status</option>
                </select>
                {temFiltro && (
                  <button type="button" onClick={limparFiltros} className="campo flex h-11 items-center gap-1.5 px-3 text-sm font-medium hover:bg-muted/60">
                    <X className="h-4 w-4" /> Limpar filtros
                  </button>
                )}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Consulta no servidor: busca, filtros, ordenação e página são aplicados antes do retorno.
                A tela recebe {TAMANHO_PAGINA_ENTREGAS} registros por página, sem o limite antigo de 500.
              </p>
            </div>

            {selecionadas.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b bg-bronze/8 px-3 py-3" aria-live="polite">
                <p className="text-sm font-semibold tabular-nums">
                  {selecionadas.size} selecionada{selecionadas.size === 1 ? "" : "s"}
                </p>
                {podeGerenciarLote && (
                  <>
                    <select
                      aria-label="Motorista para atribuir em lote"
                      value={motoristaLote}
                      disabled={opcoes.isLoading || opcoes.isError || atribuirLote.isPending}
                      onChange={(e) => setMotoristaLote(e.target.value)}
                      className="campo h-11 min-w-48 flex-1 px-3 text-sm sm:max-w-64 sm:flex-none"
                    >
                      <option value="">Escolher motorista</option>
                      {motoristasAtivos.map((motorista) => (
                        <option key={motorista.id} value={motorista.id}>{motorista.nome}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!motoristaLote || atribuiveis.length === 0 || atribuirLote.isPending}
                      onClick={() => atribuirLote.mutate()}
                      className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                    >
                      {atribuirLote.isPending ? "Atribuindo..." : `Atribuir ${atribuiveis.length}`}
                    </button>
                    <ConfirmarAcao
                      titulo={`Cancelar ${cancelaveis.length} entrega(s)?`}
                      descricao={`Somente entregas pendentes, atribuídas, em preparação ou em rota serão canceladas. ${selecionadas.size - cancelaveis.length} selecionada(s) já concluída(s), confirmada(s), contestada(s) ou cancelada(s) serão ignoradas. Os registros não serão apagados.`}
                      rotuloConfirmar="Sim, cancelar em lote"
                      pendente={cancelarLote.isPending}
                      onConfirmar={() => cancelarLote.mutate()}
                    >
                      <button
                        type="button"
                        disabled={cancelaveis.length === 0 || cancelarLote.isPending}
                        className="min-h-11 rounded-md border border-destructive/40 px-4 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                      >
                        Cancelar {cancelaveis.length}
                      </button>
                    </ConfirmarAcao>
                  </>
                )}
                <button
                  type="button"
                  onClick={exportarSelecionadas}
                  className="flex min-h-11 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted/60"
                >
                  <Download className="h-4 w-4" /> Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={() => setSelecionadas(new Map())}
                  className="min-h-11 px-2 text-sm font-medium underline decoration-bronze underline-offset-4"
                >
                  Limpar seleção
                </button>
              </div>
            )}

            <div className="@container max-h-[calc(100dvh-19rem)] min-h-72 overflow-auto">
              <table className="w-full table-fixed text-sm tabular-nums">
                <thead className="sticky top-0 z-10 bg-muted text-xs uppercase tracking-[0.08em] text-muted-foreground shadow-[0_1px_0_var(--border)]">
                  <tr>
                    <th className="w-12 px-3 py-2.5 text-left">
                      <input
                        type="checkbox"
                        aria-label="Selecionar entregas desta página"
                        checked={paginaTodaSelecionada}
                        ref={(input) => {
                          if (input) input.indeterminate = selecionadasNaPagina > 0 && !paginaTodaSelecionada;
                        }}
                        onChange={alternarPagina}
                        className="h-5 w-5 accent-primary"
                      />
                    </th>
                    <th className="px-3 py-2.5 text-left font-semibold sm:px-4">Cliente e entrega</th>
                    <th className="hidden w-36 px-4 py-2.5 text-left font-semibold @[760px]:table-cell">Loja</th>
                    <th className="hidden w-36 px-4 py-2.5 text-left font-semibold @[900px]:table-cell">Motorista</th>
                    <th className="hidden w-40 px-4 py-2.5 text-left font-semibold @[640px]:table-cell">Idade e prazo</th>
                    <th className="hidden w-36 px-4 py-2.5 text-left font-semibold @[1040px]:table-cell">GPS</th>
                    <th className="w-32 whitespace-nowrap px-3 py-2.5 text-left font-semibold sm:px-4">Status</th>
                    <th className="w-20 px-3 py-2.5 text-right font-semibold sm:px-4">Resumo</th>
                  </tr>
                </thead>
                <tbody>
                  {carregando ? (
                    <TableSkeletonRows cols={8} />
                  ) : linhas.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center">
                        <p className="font-medium text-foreground">
                          {temFiltro ? "Nenhuma entrega com esses filtros." : "Nenhuma entrega encontrada."}
                        </p>
                        {temFiltro && (
                          <button type="button" onClick={limparFiltros} className="mt-3 min-h-11 px-3 text-sm font-semibold underline decoration-bronze underline-offset-4">
                            Limpar filtros
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : linhas.map((entrega) => {
                    const prazo = prazoEntrega(entrega);
                    const gps = frescorGps(entrega);
                    const selecionada = selecionadas.has(entrega.id);
                    return (
                      <tr
                        key={entrega.id}
                        tabIndex={0}
                        aria-label={`Abrir resumo do pedido ${entrega.numero_pedido}, ${entrega.cliente_nome}`}
                        onClick={() => abrirResumo(entrega.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            abrirResumo(entrega.id);
                          }
                        }}
                        className={`cursor-pointer border-t outline-none transition-colors hover:bg-accent/35 focus-visible:bg-accent/45 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70 ${selecionada ? "bg-bronze/8" : ""}`}
                      >
                        <td className="px-3 py-3" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Selecionar pedido ${entrega.numero_pedido}`}
                            checked={selecionada}
                            onChange={() => alternarSelecao(entrega)}
                            onKeyDown={(event) => event.stopPropagation()}
                            className="h-5 w-5 accent-primary"
                          />
                        </td>
                        <td className="min-w-0 px-3 py-3 sm:px-4">
                          <span className="texto-copiavel block truncate font-medium">{entrega.cliente_nome}</span>
                          <span className="texto-copiavel mt-0.5 block truncate text-xs text-muted-foreground">
                            Pedido {entrega.numero_pedido} · <span className="font-mono">{entrega.protocolo}</span>
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground @[900px]:hidden">
                            {entrega.lojas?.nome_fantasia ?? "Loja não informada"}
                            {entrega.motoristas?.nome ? ` · ${entrega.motoristas.nome}` : " · sem motorista"}
                          </span>
                          <span className={`mt-0.5 block truncate text-xs @[640px]:hidden ${prazo.atrasada ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                            {idadeEntrega(entrega.created_at)} · {prazo.rotulo}
                            {entrega.status === "em_rota" ? ` · ${gps.rotulo}` : ""}
                          </span>
                        </td>
                        <td className="hidden truncate px-4 py-3 @[760px]:table-cell">{entrega.lojas?.nome_fantasia ?? "-"}</td>
                        <td className="hidden truncate px-4 py-3 @[900px]:table-cell">
                          {entrega.motoristas?.nome ?? <span className="font-medium text-destructive">Sem motorista</span>}
                        </td>
                        <td className="hidden px-4 py-3 @[640px]:table-cell">
                          <span className="block text-xs text-muted-foreground">{idadeEntrega(entrega.created_at)}</span>
                          <span className={`mt-0.5 block text-xs ${prazo.atrasada ? "font-semibold text-destructive" : prazo.hoje ? "font-semibold text-bronze" : "text-muted-foreground"}`}>
                            {prazo.rotulo}
                          </span>
                        </td>
                        <td className="hidden px-4 py-3 @[1040px]:table-cell">
                          <span className={`text-xs ${gps.estado === "antigo" || gps.estado === "sem-sinal" ? "font-semibold text-destructive" : gps.estado === "atual" ? "font-semibold text-success" : "text-muted-foreground"}`}>
                            {gps.rotulo}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 sm:px-4"><StatusBadge status={entrega.status} /></td>
                        <td className="whitespace-nowrap px-3 py-3 text-right sm:px-4">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              abrirResumo(entrega.id);
                            }}
                            className="min-h-11 px-2 text-sm font-semibold underline decoration-bronze underline-offset-4 hover:decoration-2"
                          >
                            Abrir
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-3 py-3">
              <p className="text-xs tabular-nums text-muted-foreground">
                {total === 0
                  ? "Nenhum registro"
                  : `Mostrando ${(pagina - 1) * TAMANHO_PAGINA_ENTREGAS + 1} a ${Math.min(pagina * TAMANHO_PAGINA_ENTREGAS, total)} de ${total}`}
                {consulta.isFetching && !carregando ? " · atualizando..." : ""}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagina <= 1 || consulta.isFetching}
                  onClick={() => atualizarBusca({ pagina: pagina - 1 > 1 ? pagina - 1 : undefined }, true)}
                  className="flex min-h-11 items-center gap-1 rounded-md border border-input bg-card px-3 text-sm font-semibold hover:bg-muted/60 disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" /> Anterior
                </button>
                <span className="min-w-20 text-center text-sm tabular-nums">{pagina} / {totalPaginas}</span>
                <button
                  type="button"
                  disabled={pagina >= totalPaginas || consulta.isFetching}
                  onClick={() => atualizarBusca({ pagina: pagina + 1 }, true)}
                  className="flex min-h-11 items-center gap-1 rounded-md border border-input bg-card px-3 text-sm font-semibold hover:bg-muted/60 disabled:opacity-50"
                >
                  Próxima <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <EntregaDrawer
        entregaId={busca.entrega ?? null}
        onFechar={() => void navigate({
          replace: true,
          search: (anterior) => ({ ...anterior, entrega: undefined }),
        })}
      />
    </div>
  );
}

interface LinhaEntrega {
  id: string;
  protocolo: string;
  numero_pedido: string | number;
  cliente_nome: string;
  endereco?: string | null;
  cidade?: string | null;
  status: string;
  loja_id: string;
  motorista_id: string | null;
  created_at: string;
  entregue_at: string | null;
  data_prevista: string | null;
  tempo_conclusao_segundos: number | null;
  gps_atualizado_em: string | null;
  chave_nfe?: string | null;
  lojas?: { nome_fantasia: string } | null;
  motoristas?: { nome: string } | null;
}
