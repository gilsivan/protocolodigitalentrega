import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Navigation, MapPin, Loader2, Package } from "lucide-react";

export const Route = createFileRoute("/app/mapa")({
  component: RotaAtiva,
});

function RotaAtiva() {
  const { role, motoristaId, loading: authLoading } = useAuth();
  const router = useRouter();

  const { data: ativa, isLoading } = useQuery({
    queryKey: ["rota-ativa", motoristaId],
    enabled: !!motoristaId,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select("*")
        .eq("motorista_id", motoristaId!)
        .eq("status", "em_rota")
        .order("data_inicio_rota", { ascending: false })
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

  return (
    <div className="max-w-md mx-auto text-center py-12 space-y-4">
      <div className="w-16 h-16 mx-auto rounded-full bg-muted flex items-center justify-center">
        <Navigation className="w-8 h-8 text-muted-foreground" />
      </div>
      <h1 className="text-xl font-bold">Nenhuma rota ativa</h1>
      <p className="text-sm text-muted-foreground">Inicie uma entrega da sua lista de pendentes para começar a rota.</p>
      <Link to="/app" className="inline-flex items-center gap-2 h-11 px-5 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary-hover">
        <Package className="w-4 h-4" /> Ver entregas pendentes
      </Link>
    </div>
  );
}
