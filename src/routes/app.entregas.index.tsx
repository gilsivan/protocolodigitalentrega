import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Plus, Search } from "lucide-react";

export const Route = createFileRoute("/app/entregas/")({
  component: EntregasPage,
});

function EntregasPage() {
  const { role, motoristaId, loading: authLoading } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const { data: entregas, isLoading } = useQuery({
    queryKey: ["entregas-list", role, motoristaId],
    enabled: !authLoading,
    queryFn: async () => {
      let q = supabase
        .from("entregas")
        .select("*, lojas(nome_fantasia), motoristas(nome)")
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

  const filtered = (entregas ?? []).filter((e) => {
    if (statusFilter && e.status !== statusFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      e.protocolo.toLowerCase().includes(s) ||
      e.numero_pedido.toLowerCase().includes(s) ||
      e.cliente_nome.toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <div>
          <p className="micro-label">{role === "motorista" ? "Atribuídas a você" : "Registro operacional"}</p>
          <h1 className="mt-1 font-serif text-[30px] font-medium leading-tight">Entregas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading || authLoading ? "Carregando registros…" : `${filtered.length} de ${(entregas ?? []).length} registros`}
          </p>
        </div>
        {role === "loja" && (
          <Link to="/app/entregas/nova" className="flex h-10 items-center gap-2 rounded-[4px] bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover">
            <Plus className="w-4 h-4" /> Nova Entrega
          </Link>
        )}
      </div>

      <div className="overflow-hidden rounded-md border bg-card">
        <div className="flex flex-col gap-3 border-b bg-muted/30 p-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por protocolo, pedido ou cliente..."
              className="h-10 w-full rounded-[4px] border border-input bg-card pl-10 pr-3 focus:outline-none focus:ring-2 focus:ring-ring/60"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-[4px] border border-input bg-card px-3 text-sm">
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
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b bg-card text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Protocolo</th>
                <th className="px-4 py-2.5 text-left font-semibold">Pedido</th>
                <th className="px-4 py-2.5 text-left font-semibold">Cliente</th>
                <th className="hidden px-4 py-2.5 text-left font-semibold md:table-cell">Motorista</th>
                <th className="hidden px-4 py-2.5 text-left font-semibold lg:table-cell">Data</th>
                <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                <th className="px-4 py-2.5"><span className="sr-only">Abrir</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading || authLoading ? (
                <TableSkeletonRows cols={7} />
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Nenhuma entrega encontrada.</td></tr>
              ) : filtered.map((e) => (
                <tr key={e.id} className="border-t transition-colors hover:bg-muted/40">
                  <td className="px-4 py-3 font-mono text-xs font-medium">{e.protocolo}</td>
                  <td className="px-4 py-3">{e.numero_pedido}</td>
                  <td className="px-4 py-3">{e.cliente_nome}</td>
                  <td className="hidden px-4 py-3 md:table-cell">{(e as never as { motoristas?: { nome: string } }).motoristas?.nome ?? "—"}</td>
                  <td className="hidden px-4 py-3 text-muted-foreground lg:table-cell">{new Date(e.created_at).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                  <td className="px-4 py-3 text-right">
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
    </div>
  );
}
