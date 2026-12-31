import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Package, Plus, Search } from "lucide-react";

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
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Package className="w-6 h-6" /> Entregas</h1>
          <p className="text-sm text-muted-foreground">
            {role === "motorista" ? "Entregas atribuídas a você" : "Painel de entregas"}
          </p>
        </div>
        {role === "loja" && (
          <Link to="/app/entregas/nova" className="h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2">
            <Plus className="w-4 h-4" /> Nova Entrega
          </Link>
        )}
      </div>

      <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
        <div className="p-4 border-b flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por protocolo, pedido ou cliente..."
              className="w-full h-10 pl-10 pr-3 rounded-md border bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 px-3 rounded-md border bg-background text-sm">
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
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Protocolo</th>
                <th className="text-left px-4 py-3">Pedido</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-left px-4 py-3 hidden md:table-cell">Motorista</th>
                <th className="text-left px-4 py-3 hidden lg:table-cell">Data</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading || authLoading ? (
                <TableSkeletonRows cols={7} />
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Nenhuma entrega encontrada.</td></tr>
              ) : filtered.map((e) => (
                <tr key={e.id} className="border-t hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs">{e.protocolo}</td>
                  <td className="px-4 py-3">{e.numero_pedido}</td>
                  <td className="px-4 py-3">{e.cliente_nome}</td>
                  <td className="px-4 py-3 hidden md:table-cell">{(e as never as { motoristas?: { nome: string } }).motoristas?.nome ?? "—"}</td>
                  <td className="px-4 py-3 hidden lg:table-cell">{new Date(e.created_at).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <Link to="/app/entregas/$id" params={{ id: e.id }} className="text-primary text-sm hover:underline">
                      Detalhes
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
