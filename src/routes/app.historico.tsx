import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { History, Loader2, CheckCircle2, Clock, MapPin } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";

export const Route = createFileRoute("/app/historico")({
  component: HistoricoMotorista,
});

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}min` : `${h}h`;
}

function HistoricoMotorista() {
  const { role, motoristaId, loading: authLoading } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["historico-motorista", motoristaId],
    enabled: !!motoristaId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("id, protocolo, numero_pedido, cliente_nome, status, entregue_at, tempo_conclusao_segundos, endereco, cidade")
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

  const total = data?.length ?? 0;
  const tempoMedio = data && data.length
    ? Math.round(data.filter(d => d.tempo_conclusao_segundos).reduce((s, d) => s + (d.tempo_conclusao_segundos ?? 0), 0) / Math.max(1, data.filter(d => d.tempo_conclusao_segundos).length))
    : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <History className="w-6 h-6 text-primary" />
        <h1 className="text-xl font-bold">Histórico</h1>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-card border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground">Entregas concluídas</div>
          <div className="text-2xl font-bold mt-1 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" /> {total}
          </div>
        </div>
        <div className="bg-card border rounded-2xl p-4">
          <div className="text-xs text-muted-foreground">Tempo médio</div>
          <div className="text-2xl font-bold mt-1 flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" /> {formatDuration(tempoMedio)}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : total === 0 ? (
        <div className="text-center text-sm text-muted-foreground py-12">Nenhuma entrega concluída ainda.</div>
      ) : (
        <div className="space-y-2">
          {data!.map((e) => (
            <Link key={e.id} to="/app/entregas/$id" params={{ id: e.id }}
              className="block bg-card border rounded-xl p-4 hover:border-primary/50 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-muted-foreground truncate">{e.protocolo}</div>
                  <div className="font-semibold truncate">{e.cliente_nome}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1 mt-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" /> {e.endereco}
                  </div>
                </div>
                <StatusBadge status={e.status} />
              </div>
              <div className="flex items-center justify-between mt-3 pt-3 border-t text-xs text-muted-foreground">
                <span>{e.entregue_at ? new Date(e.entregue_at).toLocaleString("pt-BR") : "—"}</span>
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDuration(e.tempo_conclusao_segundos)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
