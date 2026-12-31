import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const router = useRouter();
  const { loading, session, role } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      router.navigate({ to: "/auth", replace: true });
    } else if (role) {
      router.navigate({ to: "/app", replace: true });
    } else {
      router.navigate({ to: "/sem-acesso", replace: true });
    }
  }, [loading, session, role, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
      <p className="micro-label">PDE</p>
      <div className="font-serif text-xl font-medium text-foreground">Protocolo Digital de Entrega</div>
      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
    </div>
  );
}
