import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";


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
  const { role, lojaId, loading: authLoading } = useAuth();

  const { data: entregas, isLoading } = useQuery({
    queryKey: ["relatorios", role, lojaId],
    enabled: !authLoading,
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

  if (isLoading || authLoading) return <div className="text-sm text-muted-foreground">Carregando relatórios…</div>;

  return (
    <div className="space-y-5">
      <div className="pb-1">
        <p className="micro-label">Indicadores</p>
        <h1 className="font-serif text-[30px] font-medium leading-tight">Relatórios</h1>
        <p className="mt-1 text-sm text-muted-foreground">Estatísticas operacionais {role === "loja" ? "da sua loja" : "gerais"}</p>
      </div>

      <section aria-label="Indicadores" className="painel grid grid-cols-2 divide-x divide-y overflow-hidden md:grid-cols-4 md:divide-y-0">
        <Kpi label="Total" value={total} />
        <Kpi label="Entregues" value={entregues} />
        <Kpi label="Contestadas" value={contestadas} alert={contestadas > 0} />
        <Kpi label="Taxa de confirmação" value={`${taxaConf}%`} hint={`${confirmadas} de ${entregues} entregues confirmadas pelo cliente`} />
        <Kpi label="Pendentes" value={pendentes} />
        <Kpi label="Em rota" value={emRota} />
        <Kpi label="Tempo médio de rota" value={formatDuration(tempoMedio)} />
        <Kpi label="Confirmadas" value={confirmadas} hint="pelo link do cliente" />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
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
                <div className="text-[11px] font-medium">{d.value}</div>
                <div className="relative flex w-full flex-1 items-end overflow-hidden rounded-t-lg bg-muted/60">
                  <div className="w-full rounded-t-lg bg-primary transition-all duration-500" style={{ height: `${(d.value / maxDia) * 100}%` }} />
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

function Kpi({ label, value, hint, alert }: { label: string; value: string | number; hint?: string; alert?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-4 transition-colors hover:bg-muted/35 sm:px-5">
      <div className="micro-label truncate">{label}</div>
      <div className={`mt-1.5 font-serif text-[30px] font-medium leading-none tabular-nums ${alert ? "text-destructive" : ""}`}>{value}</div>
      {hint && <div className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{hint}</div>}
    </div>
  );
}
