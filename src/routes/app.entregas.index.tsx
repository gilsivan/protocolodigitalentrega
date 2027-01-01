import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Plus, Search, X } from "lucide-react";
import { ENTREGAS_SELECT_LISTA } from "@/lib/entrega-select";
import { AvisoDadosDesatualizados, EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/app/entregas/")({
  component: EntregasPage,
});

const SEM = "__sem__";

type Periodo = "" | "hoje" | "7d" | "30d";

function inicioDoPeriodo(p: Periodo): number | null {
  if (!p) return null;
  const agora = new Date();
  if (p === "hoje") {
    agora.setHours(0, 0, 0, 0);
    return agora.getTime();
  }
  return Date.now() - (p === "7d" ? 7 : 30) * 24 * 60 * 60 * 1000;
}

function EntregasPage() {
  const { role, motoristaId, loading: authLoading } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [lojaFilter, setLojaFilter] = useState<string>("");
  const [motoristaFilter, setMotoristaFilter] = useState<string>("");
  const [periodo, setPeriodo] = useState<Periodo>("");

  const {
    data: entregas,
    isLoading,
    isError,
    isFetching,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    queryKey: ["entregas-list", role, motoristaId],
    enabled: !authLoading,
    queryFn: async () => {
      let q = supabase
        .from("entregas")
        .select(ENTREGAS_SELECT_LISTA)
        .order("created_at", { ascending: false });
      if (role === "motorista" && motoristaId) q = q.eq("motorista_id", motoristaId);
      const { data, error } = await q.limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase.channel("list-entregas")
      .on("postgres_changes", { event: "*", schema: "public", table: "entregas" }, () => {
        qc.invalidateQueries({ queryKey: ["entregas-list"] });
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  type Linha = NonNullable<typeof entregas>[number] & {
    lojas?: { nome_fantasia: string } | null;
    motoristas?: { nome: string } | null;
  };
  const linhas = (entregas ?? []) as Linha[];

  // Opções dos filtros vêm dos registros carregados (respeita o papel:
  // loja só enxerga as próprias entregas, motorista só as dele).
  const lojas = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const e of linhas) if (e.loja_id) mapa.set(e.loja_id, e.lojas?.nome_fantasia ?? "Loja sem nome");
    return [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [linhas]);
  const motoristas = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const e of linhas) if (e.motorista_id) mapa.set(e.motorista_id, e.motoristas?.nome ?? "Motorista sem nome");
    return [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [linhas]);
  const temSemMotorista = linhas.some((e) => !e.motorista_id);

  const mostrarFiltroLoja = role !== "loja";
  const mostrarFiltroMotorista = role !== "motorista";
  const temFiltro = Boolean(search || statusFilter || lojaFilter || motoristaFilter || periodo);

  function limparFiltros() {
    setSearch("");
    setStatusFilter("");
    setLojaFilter("");
    setMotoristaFilter("");
    setPeriodo("");
  }

  const desde = inicioDoPeriodo(periodo);
  const filtered = linhas.filter((e) => {
    if (statusFilter && e.status !== statusFilter) return false;
    if (lojaFilter && e.loja_id !== lojaFilter) return false;
    if (motoristaFilter === SEM ? e.motorista_id : motoristaFilter && e.motorista_id !== motoristaFilter) return false;
    if (desde != null && new Date(e.created_at).getTime() < desde) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      e.protocolo.toLowerCase().includes(s) ||
      String(e.numero_pedido ?? "").toLowerCase().includes(s) ||
      e.cliente_nome.toLowerCase().includes(s) ||
      (e.lojas?.nome_fantasia ?? "").toLowerCase().includes(s) ||
      (e.motoristas?.nome ?? "").toLowerCase().includes(s) ||
      (e.chave_nfe ?? "").includes(s.replace(/\D/g, "") || "\u0000")
    );
  });

  const selectCls = "h-10 campo px-3 text-sm";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-1">
        <div>
          <p className="micro-label">{role === "motorista" ? "Atribuídas a você" : "Registro operacional"}</p>
          <h1 className="mt-1 font-serif text-[30px] font-medium leading-tight">Entregas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading || authLoading
              ? "Carregando registros..."
              : isError && !entregas
                ? "Os registros não foram carregados."
                : `${filtered.length} de ${linhas.length} registros`}
          </p>
        </div>
        {role === "loja" && (
          <Link to="/app/entregas/nova" className="flex h-11 items-center gap-2 rounded-[11px] bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary-hover hover:shadow-md">
            <Plus className="w-4 h-4" /> Nova Entrega
          </Link>
        )}
      </div>

      {isError && !entregas ? (
        <EstadoErro
          titulo="Não foi possível carregar as entregas"
          descricao="A lista foi ocultada para não parecer que não existe nenhuma entrega. Tente novamente antes de criar, cancelar ou atribuir qualquer registro."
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
      <div className="painel overflow-hidden">
        <div className="flex flex-col gap-3 border-b bg-muted/30 p-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por protocolo, pedido, cliente, loja, motorista ou chave NF-e..."
              className="h-10 w-full campo pl-10 pr-3 focus:outline-none focus:ring-2 focus:ring-ring/60"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {mostrarFiltroLoja && (
              <select aria-label="Filtrar por loja" value={lojaFilter} onChange={(e) => setLojaFilter(e.target.value)} className={`${selectCls} min-w-0 max-w-full flex-1 sm:max-w-56 sm:flex-none`}>
                <option value="">Todas as lojas</option>
                {lojas.map((l) => (
                  <option key={l.id} value={l.id}>{l.nome}</option>
                ))}
              </select>
            )}
            {mostrarFiltroMotorista && (
              <select aria-label="Filtrar por motorista" value={motoristaFilter} onChange={(e) => setMotoristaFilter(e.target.value)} className={`${selectCls} min-w-0 max-w-full flex-1 sm:max-w-56 sm:flex-none`}>
                <option value="">Todos os motoristas</option>
                {motoristas.map((m) => (
                  <option key={m.id} value={m.id}>{m.nome}</option>
                ))}
                {temSemMotorista && <option value={SEM}>Sem motorista</option>}
              </select>
            )}
            <select aria-label="Filtrar por status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${selectCls} min-w-0 max-w-full flex-1 sm:max-w-56 sm:flex-none`}>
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
            <select aria-label="Filtrar por período" value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} className={`${selectCls} min-w-0 max-w-full flex-1 sm:max-w-56 sm:flex-none`}>
              <option value="">Todo o período</option>
              <option value="hoje">Hoje</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d">Últimos 30 dias</option>
            </select>
            {temFiltro && (
              <button type="button" onClick={limparFiltros} className="flex h-10 items-center gap-1.5 campo px-3 text-sm font-medium hover:bg-muted/60">
                <X className="h-4 w-4" /> Limpar filtros
              </button>
            )}
          </div>
        </div>
        <div className="@container overflow-x-hidden">
          <table className="w-full table-fixed text-sm tabular-nums">
            <thead className="border-b bg-muted/45 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="hidden w-[184px] px-4 py-2.5 text-left font-semibold @[540px]:table-cell">Protocolo</th>
                <th className="hidden w-[84px] px-4 py-2.5 text-left font-semibold @[1000px]:table-cell">Pedido</th>
                <th className="px-3 py-2.5 text-left font-semibold sm:px-4">Cliente</th>
                <th className="hidden w-[140px] px-4 py-2.5 text-left font-semibold @[680px]:table-cell">Loja</th>
                <th className="hidden w-[140px] px-4 py-2.5 text-left font-semibold @[820px]:table-cell">Motorista</th>
                <th className="hidden w-[104px] px-4 py-2.5 text-left font-semibold @[920px]:table-cell">Data</th>
                <th className="w-[128px] whitespace-nowrap px-3 py-2.5 text-left font-semibold sm:px-4">Status</th>
                <th className="w-[64px] px-3 py-2.5 sm:px-4"><span className="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading || authLoading ? (
                <TableSkeletonRows cols={8} />
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                  {temFiltro ? "Nenhuma entrega com esses filtros." : "Nenhuma entrega encontrada."}
                </td></tr>
              ) : filtered.map((e) => (
                <tr key={e.id} className="border-t transition-colors hover:bg-accent/35">
                  <td className="hidden truncate whitespace-nowrap px-4 py-3 font-mono text-xs font-medium @[540px]:table-cell">{e.protocolo}</td>
                  <td className="hidden truncate px-4 py-3 @[1000px]:table-cell">{e.numero_pedido}</td>
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <span className="block truncate">{e.cliente_nome}</span>
                    <span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground @[540px]:hidden">{e.protocolo}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground @[820px]:hidden">
                      {e.lojas?.nome_fantasia ?? "-"}{e.motoristas?.nome ? ` · ${e.motoristas.nome}` : " · sem motorista"}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground @[1000px]:hidden">
                      Pedido {e.numero_pedido} · {new Date(e.created_at).toLocaleDateString("pt-BR")}
                    </span>
                  </td>
                  <td className="hidden truncate px-4 py-3 @[680px]:table-cell">{e.lojas?.nome_fantasia ?? "-"}</td>
                  <td className="hidden truncate px-4 py-3 @[820px]:table-cell">{e.motoristas?.nome ?? <span className="text-muted-foreground">Sem motorista</span>}</td>
                  <td className="hidden truncate px-4 py-3 text-muted-foreground @[920px]:table-cell">{new Date(e.created_at).toLocaleDateString("pt-BR")}</td>
                  <td className="whitespace-nowrap px-3 py-3 sm:px-4"><StatusBadge status={e.status} /></td>
                  <td className="whitespace-nowrap px-3 py-3 text-right sm:px-4">
                    <Link to="/app/entregas/$id" params={{ id: e.id }} className="text-sm font-medium underline decoration-bronze underline-offset-4 hover:decoration-2">
                      Abrir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
