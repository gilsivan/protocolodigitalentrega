import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/sem-acesso")({
  component: SemAcesso,
});

function SemAcesso() {
  const router = useRouter();
  const { session, role, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) router.navigate({ to: "/auth", replace: true });
    else if (role) router.navigate({ to: "/app", replace: true });
  }, [loading, session, role, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md text-center bg-card border rounded-xl p-8 shadow-sm">
        <div className="mx-auto w-14 h-14 rounded-full bg-warning/20 flex items-center justify-center">
          <AlertTriangle className="w-7 h-7 text-warning-foreground" />
        </div>
        <h1 className="text-xl font-semibold mt-4">Aguardando liberação</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Sua conta foi criada, mas ainda não possui um perfil atribuído.
          Solicite ao administrador que atribua seu perfil (Loja, Motorista ou Administrador).
        </p>
        <button
          onClick={async () => { await supabase.auth.signOut(); router.navigate({ to: "/auth", replace: true }); }}
          className="mt-6 h-10 px-4 rounded-md border hover:bg-muted text-sm"
        >
          Sair
        </button>
      </div>
    </div>
  );
}
