import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { HistoricoJornadaKmMotorista, JornadaKmMotorista } from "@/components/jornada-km-motorista";

export const Route = createFileRoute("/app/jornada-km")({
  component: JornadaKmPage,
});

function JornadaKmPage() {
  const router = useRouter();
  const { role, motoristaId, loading: authLoading } = useAuth();
  const permitido = role === "motorista";

  useEffect(() => {
    if (authLoading || !role || permitido) return;
    toast.error("Jornada de KM é só para o motorista.");
    router.navigate({ to: "/app", replace: true });
  }, [authLoading, role, permitido, router]);

  if (authLoading || !permitido) {
    return (
      <div className="flex justify-center py-12" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="pb-1">
        <p className="micro-label">Motorista</p>
        <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">Jornada de KM</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hodômetro de entrada e saída do dia, com foto do painel quando quiser. Não trava a rota.
        </p>
      </div>
      <JornadaKmMotorista motoristaId={motoristaId} />
      <HistoricoJornadaKmMotorista motoristaId={motoristaId} />
    </div>
  );
}
