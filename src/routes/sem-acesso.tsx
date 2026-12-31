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
      <div className="w-full max-w-md border-t-2 border-warning bg-card p-6">
        <p className="micro-label flex items-center gap-2"><AlertTriangle className="h-3.5 w-3.5 text-warning" /> Acesso pendente</p>
        <h1 className="mt-3 font-serif text-2xl font-medium">Aguardando liberação</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Sua conta foi criada, mas ainda não possui um perfil atribuído.
          Solicite ao administrador que atribua seu perfil (Loja, Motorista ou Administrador).
        </p>
        <button
          onClick={async () => { await supabase.auth.signOut(); router.navigate({ to: "/auth", replace: true }); }}
          className="mt-6 h-10 rounded-[4px] border border-input bg-card px-4 text-sm font-medium hover:bg-muted/60"
        >
          Sair
        </button>
      </div>
    </div>
  );
}
