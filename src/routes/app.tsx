import { createFileRoute, Outlet, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { AppShell } from "@/components/app-shell";
import { Loader2 } from "lucide-react";
import { FilaOfflineStatus } from "@/components/fila-offline-status";
import { iniciarPushMotorista, iniciarSincronizacaoNativa } from "@/lib/nativo";

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

function AppLayout() {
  const router = useRouter();
  const { loading, session, role, user, lojaId, motoristaId } = useAuth();

  useEffect(() => {
    if (role === "motorista" && user) {
      void iniciarSincronizacaoNativa();
      void iniciarPushMotorista(user.id, motoristaId);
    }
  }, [role, user, motoristaId]);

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
    <AppShell role={role} userEmail={user?.email ?? ""} lojaId={lojaId} motoristaId={motoristaId}>
      <>{role === "motorista" && <FilaOfflineStatus />}<Outlet /></>
    </AppShell>
  );
}
