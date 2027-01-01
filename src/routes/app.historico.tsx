import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { IconLoja, IconLocal, IconTempo } from "@/components/icones";
import { StatusBadge } from "@/components/status-badge";
import { AvisoDadosDesatualizados, EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/app/historico")({
  component: HistoricoMotorista,
});

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "-";
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}min` : `${h}h`;
}

function HistoricoMotorista() {
  const { role, motoristaId, loading: authLoading } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const {
    data,
    isLoading,
    isError,
    isFetching,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    queryKey: ["historico-motorista", motoristaId],
    enabled: !!motoristaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("id, protocolo, numero_pedido, cliente_nome, status, entregue_at, tempo_conclusao_segundos, endereco, cidade, lojas(nome_fantasia)")
        .eq("motorista_id", motoristaId!)
        .in("status", ["entregue", "confirmada", "contestada"])
        .order("entregue_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });

  if (authLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (role !== "motorista") return <div className="text-muted-foreground">Apenas motoristas.</div>;
  if (isError && !data) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 sm:space-y-5">
        <div>
          <p className="micro-label hidden sm:block">Motorista</p>
          <h1 className="font-serif text-[22px] sm:mt-1 sm:text-3xl font-medium leading-tight">Histórico</h1>
        </div>
        <EstadoErro
          titulo="Não foi possível carregar seu histórico"
          descricao="Os totais foram ocultados para não mostrar zero como se você não tivesse entregas concluídas."
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      </div>
    );
  }

  type Linha = NonNullable<typeof data>[number] & { lojas?: { nome_fantasia: string } | null };
  const linhas = (data ?? []) as Linha[];
  const filtered = linhas.filter((e) => {
    if (statusFilter && e.status !== statusFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return e.protocolo.toLowerCase().includes(q) || String(e.numero_pedido ?? "").toLowerCase().includes(q)
      || e.cliente_nome.toLowerCase().includes(q) || (e.lojas?.nome_fantasia ?? "").toLowerCase().includes(q);
  });
  const total = data?.length ?? 0;
  const tempoMedio = data && data.length
    ? Math.round(data.filter(d => d.tempo_conclusao_segundos).reduce((s, d) => s + (d.tempo_conclusao_segundos ?? 0), 0) / Math.max(1, data.filter(d => d.tempo_conclusao_segundos).length))
    : 0;

  return (
    <div className="mx-auto max-w-2xl space-y-3 sm:space-y-5">
      <div>
        <p className="micro-label hidden sm:block">Motorista</p>
        <h1 className="font-serif text-[22px] sm:mt-1 sm:text-3xl font-medium leading-tight">Histórico</h1>
      </div>

      {isError && (
        <AvisoDadosDesatualizados
          atualizadoEm={dataUpdatedAt}
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      )}

      <section aria-label="Resumo do histórico" className="painel nao-selecionavel grid grid-cols-2 divide-x overflow-hidden">
        <div className="px-3 py-2.5 transition-colors hover:bg-muted/35 sm:px-5 sm:py-4">
          <div className="micro-label">Concluídas</div>
          <div className="mt-1 font-serif text-[22px] sm:mt-1.5 sm:text-3xl font-medium leading-none tabular-nums">{total}</div>
        </div>
        <div className="px-3 py-2.5 transition-colors hover:bg-muted/35 sm:px-5 sm:py-4">
          <div className="micro-label">Tempo médio</div>
          <div className="mt-1 font-serif text-[22px] sm:mt-1.5 sm:text-3xl font-medium leading-none tabular-nums">{formatDuration(tempoMedio)}</div>
        </div>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar pedido, cliente ou loja"
            className="campo h-11 w-full pl-10 pr-3 text-base sm:text-sm" />
        </div>
        <select aria-label="Filtrar por status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="campo h-11 px-3 text-base sm:text-sm">
          <option value="">Todos os status</option>
          <option value="entregue">Entregue</option>
          <option value="confirmada">Confirmada</option>
          <option value="contestada">Contestada</option>
        </select>
      </div>
      {!isLoading && (search || statusFilter) && (
        <p className="-mt-3 text-xs text-muted-foreground">{filtered.length} de {total} registros</p>
      )}

      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center text-sm text-muted-foreground py-8 sm:py-12">{total === 0 ? "Nenhuma entrega concluída ainda." : "Nenhuma entrega com esses filtros."}</div>
      ) : (
        <div className="divide-y painel overflow-hidden">
          {filtered.map((e) => (
            <Link key={e.id} to="/app/entregas/$id" params={{ id: e.id }}
              className="block px-3 py-2.5 transition-colors hover:bg-muted/40 sm:px-4 sm:py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="hidden text-xs font-mono text-muted-foreground truncate sm:block">{e.protocolo}</div>
                  <div className="truncate text-[15px] font-semibold sm:text-sm sm:font-medium">{e.cliente_nome}</div>
                  <div className="text-[13px] text-muted-foreground flex items-center gap-1 mt-0.5 truncate sm:text-xs sm:mt-1">
                    <IconLoja className="w-3 h-3 shrink-0" /> {e.lojas?.nome_fantasia ?? "-"}
                  </div>
                  <div className="text-[13px] text-muted-foreground flex items-center gap-1 mt-0.5 truncate sm:text-xs sm:mt-1">
                    <IconLocal className="w-3 h-3 shrink-0" /> {e.endereco}
                  </div>
                </div>
                <StatusBadge status={e.status} />
              </div>
              <div className="flex items-center justify-between mt-2 pt-2 border-t text-xs sm:mt-3 sm:pt-3 text-muted-foreground">
                <span>{e.entregue_at ? new Date(e.entregue_at).toLocaleString("pt-BR") : "-"}</span>
                <span className="flex items-center gap-1"><IconTempo className="w-3 h-3" /> {formatDuration(e.tempo_conclusao_segundos)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
