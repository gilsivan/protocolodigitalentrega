import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";

export type AppRole = "admin" | "loja" | "motorista";

export interface AuthState {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  lojaId: string | null;
  motoristaId: string | null;
  loading: boolean;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    session: null, user: null, role: null, lojaId: null, motoristaId: null, loading: true,
  });

  useEffect(() => {
    let mounted = true;

    async function loadRole(userId: string) {
      const { data } = await supabase
        .from("user_roles")
        .select("role, loja_id, motorista_id")
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();
      return data;
    }

    const { data: sub } = supabase.auth.onAuthStateChange(async (_e, session) => {
      if (!mounted) return;
      if (!session?.user) {
        setState({ session: null, user: null, role: null, lojaId: null, motoristaId: null, loading: false });
        return;
      }
      // defer role fetch
      setTimeout(async () => {
        const roleRow = await loadRole(session.user.id);
        if (!mounted) return;
        setState({
          session,
          user: session.user,
          role: (roleRow?.role as AppRole) ?? null,
          lojaId: roleRow?.loja_id ?? null,
          motoristaId: roleRow?.motorista_id ?? null,
          loading: false,
        });
      }, 0);
    });

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      if (!session?.user) {
        setState((s) => ({ ...s, loading: false }));
        return;
      }
      const roleRow = await loadRole(session.user.id);
      if (!mounted) return;
      setState({
        session,
        user: session.user,
        role: (roleRow?.role as AppRole) ?? null,
        lojaId: roleRow?.loja_id ?? null,
        motoristaId: roleRow?.motorista_id ?? null,
        loading: false,
      });
    });

    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  return state;
}

export const STATUS_ENTREGA: Record<string, { label: string; color: string }> = {
  pendente: { label: "Pendente", color: "bg-muted text-muted-foreground" },
  motorista_atribuido: { label: "Motorista Atribuído", color: "bg-accent text-accent-foreground" },
  em_preparacao: { label: "Em Preparação", color: "bg-warning/20 text-warning-foreground" },
  em_rota: { label: "Em Rota", color: "bg-primary/15 text-primary" },
  entregue: { label: "Entregue", color: "bg-success/20 text-success-foreground" },
  confirmada: { label: "Confirmada", color: "bg-success text-success-foreground" },
  contestada: { label: "Contestada", color: "bg-destructive/15 text-destructive" },
  cancelada: { label: "Cancelada", color: "bg-muted text-muted-foreground" },
};
