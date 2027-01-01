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
    <div className="space-y-5">
      <div>
        <p className="micro-label">Rota</p>
        <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">
          {emRota > 0 ? "Rota em andamento" : "Iniciar rota"}
        </h1>
        <p className="mt-2 text-base leading-relaxed text-muted-foreground">
          {lista.length === 0
            ? "Entregas atribuídas a você aparecem aqui como paradas para iniciar a rota."
            : aguardando > 0 && emRota > 0
              ? `${emRota} ${emRota === 1 ? "entrega em rota" : "entregas em rota"} e ${aguardando} aguardando saída.`
              : aguardando > 0
                ? `${aguardando} ${aguardando === 1 ? "entrega atribuída aguardando" : "entregas atribuídas aguardando"} você iniciar a rota.`
                : `${emRota} ${emRota === 1 ? "entrega em rota" : "entregas em rota"}.`}
        </p>
      </div>

      {lista.length > 0 ? (
        <RotaMotorista entregas={lista} />
      ) : (
        <div className="painel px-5 py-10 text-center">
          <h2 className="font-serif text-2xl font-medium">Nenhuma entrega para iniciar</h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-muted-foreground">
            Quando a loja atribuir uma entrega a você, ela aparece nesta tela como parada, mesmo antes de a rota começar.
          </p>
          <Link to="/app" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-md bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary-hover">
            <IconPendentes className="w-5 h-5" /> Ver minhas entregas
          </Link>
        </div>
      )}
    </div>
  );
}
