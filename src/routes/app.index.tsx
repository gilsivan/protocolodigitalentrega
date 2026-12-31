import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Package, Truck, CheckCircle2, AlertTriangle, Clock, MapPin, TrendingUp } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/app/")({
  component: Dashboard,
});

function KPI({ icon: Icon, label, value, tint, loading }: { icon: typeof Package; label: string; value: string | number; tint: string; loading?: boolean }) {
  return (
    <div className="bg-card rounded-xl border p-5 flex items-start gap-4 shadow-sm">
      <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${tint}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</div>
        <div className="text-2xl font-bold mt-0.5">{loading ? <Skeleton className="h-7 w-12" /> : value}</div>
      </div>
    </div>
  );
}

function Dashboard() {
  const { role, lojaId, motoristaId, loading: authLoading } = useAuth();

  const { data: entregas, isLoading } = useQuery({
    queryKey: ["entregas-dash", role, lojaId, motoristaId],
    enabled: !authLoading,
    queryFn: async () => {
      let q = supabase.from("entregas").select("*").order("created_at", { ascending: false });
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

  const title = role === "motorista" ? "Minhas Entregas" : "Dashboard Executivo";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-muted-foreground">Visão geral da operação em tempo real</p>
        </div>
        {role === "loja" && (
          <Link to="/app/entregas/nova" className="h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2">
            <Package className="w-4 h-4" /> Nova Entrega
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        <KPI icon={Package} label="Total" value={kpis.total} tint="bg-primary/10 text-primary" loading={isLoading || authLoading} />
        <KPI icon={Clock} label="Pendentes" value={kpis.pendentes} tint="bg-warning/25 text-warning-foreground" loading={isLoading || authLoading} />
        <KPI icon={Truck} label="Em Rota" value={kpis.em_rota} tint="bg-accent text-accent-foreground" loading={isLoading || authLoading} />
        <KPI icon={CheckCircle2} label="Entregues" value={kpis.entregues} tint="bg-success/20 text-success-foreground" loading={isLoading || authLoading} />
        <KPI icon={CheckCircle2} label="Confirmadas" value={kpis.confirmadas} tint="bg-success text-success-foreground" loading={isLoading || authLoading} />
        <KPI icon={AlertTriangle} label="Contestadas" value={kpis.contestadas} tint="bg-destructive/15 text-destructive" loading={isLoading || authLoading} />
        <KPI icon={TrendingUp} label="Taxa Conf." value={`${taxa}%`} tint="bg-primary/10 text-primary" loading={isLoading || authLoading} />
        <KPI icon={MapPin} label="KM Totais" value={kpis.km.toFixed(1)} tint="bg-primary/10 text-primary" loading={isLoading || authLoading} />
      </div>

      <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="font-semibold">Entregas recentes</h2>
          <Link to="/app/entregas" className="text-sm text-primary hover:underline">Ver todas</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Protocolo</th>
                <th className="text-left px-4 py-3">Pedido</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-left px-4 py-3 hidden md:table-cell">Data</th>
                <th className="text-left px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(isLoading || authLoading) && <TableSkeletonRows cols={5} rows={4} />}
              {!isLoading && !authLoading && list.slice(0, 8).map((e) => (
                <tr key={e.id} className="border-t hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs">{e.protocolo}</td>
                  <td className="px-4 py-3">{e.numero_pedido}</td>
                  <td className="px-4 py-3">{e.cliente_nome}</td>
                  <td className="px-4 py-3 hidden md:table-cell">{new Date(e.created_at).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                </tr>
              ))}
              {!isLoading && !authLoading && list.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Nenhuma entrega registrada ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
