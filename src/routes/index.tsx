import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { Package, Loader2 } from "lucide-react";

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
    <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4">
      <div className="w-14 h-14 rounded-xl bg-primary flex items-center justify-center">
        <Package className="w-7 h-7 text-primary-foreground" />
      </div>
      <div className="text-lg font-semibold text-foreground">Protocolo Digital de Entregas</div>
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );
}
