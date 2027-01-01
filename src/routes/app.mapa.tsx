import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { IconPendentes } from "@/components/icones";
import { EstadoErro } from "@/components/estado-erro";
import { RotaMotorista } from "@/components/rota-motorista";
import { ENTREGAS_SELECT_LISTA } from "@/lib/entrega-select";
import { STATUS_DA_ROTA } from "@/lib/rota";

export const Route = createFileRoute("/app/mapa")({
  component: RotaAtiva,
});

function RotaAtiva() {
  const { role, motoristaId, loading: authLoading } = useAuth();

  const {
    data: entregas,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["motorista-rota", motoristaId],
    enabled: !!motoristaId,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("entregas")
        .select(ENTREGAS_SELECT_LISTA)
        .eq("motorista_id", motoristaId!)
        .in("status", [...STATUS_DA_ROTA])
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  if (authLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (role !== "motorista") {
    return <div className="text-muted-foreground">Disponível apenas para motoristas.</div>;
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (isError && !entregas) {
    return (
      <div className="mx-auto max-w-md">
        <EstadoErro
          titulo="Não foi possível verificar sua rota"
          descricao="Isso não confirma que você está sem entregas. A consulta falhou; tente novamente antes de iniciar outra entrega."
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      </div>
    );
  }

  const lista = entregas ?? [];
  const emRota = lista.filter((e) => e.status === "em_rota").length;
  const aguardando = lista.length - emRota;

  return (
    <div className="space-y-3 sm:space-y-5">
      <div>
        <p className="micro-label hidden sm:block">Rota</p>
        <h1 className="font-serif text-[22px] font-medium leading-tight sm:mt-1 sm:text-3xl">
          {emRota > 0 ? "Rota em andamento" : "Iniciar rota"}
        </h1>
        <p className="mt-0.5 hidden truncate text-sm text-muted-foreground sm:mt-2 sm:block sm:text-base sm:leading-relaxed">
          {lista.length === 0
            ? "Nenhuma entrega atribuída."
            : aguardando > 0 && emRota > 0
              ? `${emRota} ${emRota === 1 ? "entrega em rota" : "entregas em rota"} e ${aguardando} aguardando saída.`
              : aguardando > 0
                ? `${aguardando} aguardando saída.`
                : `${emRota} ${emRota === 1 ? "entrega em rota" : "entregas em rota"}.`}
        </p>
      </div>

      {lista.length > 0 ? (
        <RotaMotorista entregas={lista} />
      ) : (
        <div className="painel px-4 py-6 text-center sm:px-5 sm:py-10">
          <h2 className="font-serif text-xl font-medium sm:text-2xl">Nenhuma entrega para iniciar</h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-snug text-muted-foreground sm:mt-2 sm:text-base sm:leading-relaxed">
            Entregas atribuídas aparecem aqui.
          </p>
          <Link to="/app" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold sm:mt-6 sm:min-h-12 sm:px-5 sm:text-base text-primary-foreground hover:bg-primary-hover">
            <IconPendentes className="w-5 h-5" /> Ver minhas entregas
          </Link>
        </div>
      )}
    </div>
  );
}
