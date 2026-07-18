import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Package, CheckCircle2, AlertTriangle, Clock, TrendingUp, Truck } from "lucide-react";

export const Route = createFileRoute("/app/relatorios")({
  component: Relatorios,
});

function formatDuration(seconds: number): string {
  if (!seconds) return "—";
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${rm}min` : `${h}h`;
}

function Relatorios() {
  const { role, lojaId } = useAuth();

  const { data: entregas, isLoading } = useQuery({
    queryKey: ["relatorios", role, lojaId],
    queryFn: async () => {
      let q = supabase.from("entregas").select("id, status, created_at, entregue_at, tempo_conclusao_segundos, motorista_id, loja_id");
      if (role === "loja" && lojaId) q = q.eq("loja_id", lojaId);
      const { data, error } = await q.limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });

  const list = entregas ?? [];
  const total = list.length;
  const entregues = list.filter((e) => ["entregue", "confirmada"].includes(e.status)).length;
  const confirmadas = list.filter((e) => e.status === "confirmada").length;
  const contestadas = list.filter((e) => e.status === "contestada").length;
  const pendentes = list.filter((e) => ["pendente", "motorista_atribuido", "em_preparacao"].includes(e.status)).length;
  const emRota = list.filter((e) => e.status === "em_rota").length;
  const taxaConf = entregues ? Math.round((confirmadas / entregues) * 100) : 0;

  const comTempo = list.filter((e) => e.tempo_conclusao_segundos);
  const tempoMedio = comTempo.length ? Math.round(comTempo.reduce((s, e) => s + (e.tempo_conclusao_segundos ?? 0), 0) / comTempo.length) : 0;

  // Status distribution for bar chart
  const distribuicao = [
    { label: "Pendentes", value: pendentes, color: "bg-warning" },
    { label: "Em Rota", value: emRota, color: "bg-primary" },
    { label: "Entregues", value: entregues, color: "bg-success" },
    { label: "Contestadas", value: contestadas, color: "bg-destructive" },
  ];
  const max = Math.max(1, ...distribuicao.map((d) => d.value));

  // Últimos 7 dias
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const dias = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(hoje); d.setDate(d.getDate() - (6 - i));
    const iso = d.toISOString().slice(0, 10);
    const count = list.filter((e) => e.created_at?.startsWith(iso)).length;
    return { label: d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" }), value: count };
  });
  const maxDia = Math.max(1, ...dias.map(d => d.value));

  if (isLoading) return <div className="text-muted-foreground">Carregando relatórios...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><FileText className="w-6 h-6 text-primary" /> Relatórios</h1>
        <p className="text-sm text-muted-foreground">Estatísticas operacionais {role === "loja" ? "da sua loja" : "gerais"}</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Kpi icon={Package} label="Total" value={total} tint="bg-primary/10 text-primary" />
        <Kpi icon={CheckCircle2} label="Entregues" value={entregues} tint="bg-success/20 text-success-foreground" />
        <Kpi icon={AlertTriangle} label="Contestadas" value={contestadas} tint="bg-destructive/15 text-destructive" />
        <Kpi icon={TrendingUp} label="Taxa Conf." value={`${taxaConf}%`} tint="bg-primary/10 text-primary" />
        <Kpi icon={Clock} label="Pendentes" value={pendentes} tint="bg-warning/25 text-warning-foreground" />
        <Kpi icon={Truck} label="Em Rota" value={emRota} tint="bg-accent text-accent-foreground" />
        <Kpi icon={Clock} label="Tempo médio rota" value={formatDuration(tempoMedio)} tint="bg-primary/10 text-primary" />
        <Kpi icon={CheckCircle2} label="Confirmadas" value={confirmadas} tint="bg-success text-success-foreground" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border rounded-xl p-5">
          <h2 className="font-semibold mb-4">Distribuição por status</h2>
          <div className="space-y-3">
            {distribuicao.map((d) => (
              <div key={d.label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-muted-foreground">{d.label}</span>
                  <span className="font-medium">{d.value}</span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div className={`h-full ${d.color}`} style={{ width: `${(d.value / max) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-card border rounded-xl p-5">
          <h2 className="font-semibold mb-4">Entregas criadas (últimos 7 dias)</h2>
          <div className="flex items-end gap-2 h-40">
            {dias.map((d) => (
              <div key={d.label} className="flex-1 flex flex-col items-center gap-1">
                <div className="text-[11px] font-medium">{d.value}</div>
                <div className="w-full bg-primary/20 rounded-t relative flex-1 flex items-end">
                  <div className="w-full bg-primary rounded-t transition-all" style={{ height: `${(d.value / maxDia) * 100}%` }} />
                </div>
                <div className="text-[10px] text-muted-foreground uppercase">{d.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, tint }: { icon: typeof Package; label: string; value: string | number; tint: string }) {
  return (
    <div className="bg-card border rounded-xl p-4 flex items-start gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tint}`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium truncate">{label}</div>
        <div className="text-xl font-bold mt-0.5">{value}</div>
      </div>
    </div>
  );
}
