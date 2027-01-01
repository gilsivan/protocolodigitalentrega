import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { IconPendentes } from "@/components/icones";
import { EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/app/mapa")({
  component: RotaAtiva,
});

function RotaAtiva() {
  const { role, motoristaId, loading: authLoading } = useAuth();
  const router = useRouter();

  const {
    data: ativa,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["rota-ativa", motoristaId],
    enabled: !!motoristaId,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("id")
        .eq("motorista_id", motoristaId!)
        .eq("status", "em_rota")
        .order("ordem_rota", { ascending: true, nullsFirst: false })
        .order("data_inicio_rota", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (ativa) router.navigate({ to: "/app/entregas/$id", params: { id: ativa.id }, replace: true });
  }, [ativa, router]);

  if (authLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (role !== "motorista") {
    return <div className="text-muted-foreground">Disponível apenas para motoristas.</div>;
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (isError && !ativa) {
    return (
      <div className="mx-auto max-w-md">
        <EstadoErro
          titulo="Não foi possível verificar sua rota"
          descricao="Isso não confirma que você está sem rota ativa. A consulta falhou; tente novamente antes de iniciar outra entrega."
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md border-t-2 border-foreground py-10">
      <p className="micro-label">Rota ativa</p>
      <h1 className="mt-2 font-serif text-[28px] font-medium leading-tight">Nenhuma rota ativa</h1>
      <p className="mt-2 text-sm text-muted-foreground">Inicie uma entrega da sua lista de pendentes para começar a rota.</p>
      <Link to="/app" className="mt-6 inline-flex h-11 items-center gap-2 rounded-[10px] bg-primary px-5 font-medium text-primary-foreground hover:bg-primary-hover">
        <IconPendentes className="w-4 h-4" /> Ver entregas pendentes
      </Link>
    </div>
  );
}
