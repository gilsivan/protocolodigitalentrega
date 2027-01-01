import { createFileRoute, Outlet, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { Loader2 } from "lucide-react";
import { FilaOfflineStatus } from "@/components/fila-offline-status";
import { ehAppNativo, iniciarPushUsuario, iniciarSincronizacaoNativa } from "@/lib/nativo";
import { registrarPushWeb } from "@/lib/push-web";

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

function AppLayout() {
  const router = useRouter();
  const { loading, session, role, user, lojaId, motoristaId } = useAuth();

  useEffect(() => {
    if (!role || !user) return;
    if (role === "motorista") void iniciarSincronizacaoNativa();
    // Push para todos os papéis: motorista recebe nova entrega,
    // loja/admin recebem entrega concluída. No navegador só
    // registra se a permissão já foi concedida (botão no menu pede).
    const vinculo = { motoristaId, lojaId };
    if (ehAppNativo()) void iniciarPushUsuario(user.id, vinculo);
    else void registrarPushWeb(user.id, vinculo, false);
  }, [role, user, motoristaId, lojaId]);

  useEffect(() => {
    if (loading) return;
    if (!session) router.navigate({ to: "/auth", replace: true });
    else if (!role) router.navigate({ to: "/sem-acesso", replace: true });
  }, [loading, session, role, router]);

  if (loading || !session || !role) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <AppShell role={role} userId={user?.id ?? null} userEmail={user?.email ?? ""} lojaId={lojaId} motoristaId={motoristaId}>
      <>{role === "motorista" && <FilaOfflineStatus />}<Outlet /></>
    </AppShell>
  );
}
