import { useSyncExternalStore } from "react";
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

const initialState: AuthState = {
  session: null, user: null, role: null, lojaId: null, motoristaId: null, loading: true,
};

// Estado de autenticação compartilhado por toda a aplicação.
// Antes cada página chamava useAuth() e recarregava sessão/papel do zero,
// o que causava flashes de "Acesso restrito" e listas vazias ao navegar.
let state: AuthState = initialState;
let started = false;
const listeners = new Set<() => void>();

function setState(next: AuthState) {
  state = next;
  listeners.forEach((l) => l());
}

async function loadRole(userId: string) {
  const { data } = await supabase
    .from("user_roles")
    .select("role, loja_id, motorista_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return data;
}

let applySeq = 0;

async function applySession(session: Session | null, allowClear = false) {
  const seq = ++applySeq;
  if (!session?.user) {
    // Leitura atrasada (getSession/INITIAL_SESSION de antes do login) não
    // pode apagar uma sessão recém-estabelecida. Só SIGNED_OUT limpa.
    if (!allowClear && state.session) return;
    setState({ session: null, user: null, role: null, lojaId: null, motoristaId: null, loading: false });
    return;
  }
  // Mantém loading=true até o papel chegar, para nenhuma tela
  // decidir acesso com role ainda desconhecido.
  if (state.user?.id !== session.user.id) {
    setState({ ...state, session, user: session.user, loading: true });
  }
  const roleRow = await loadRole(session.user.id);
  // Ignora resposta atrasada se outra transição de auth começou no meio
  // (troca de usuário, logout ou novo login).
  if (seq !== applySeq || state.user?.id !== session.user.id) return;
  setState({
    session,
    user: session.user,
    role: (roleRow?.role as AppRole) ?? null,
    lojaId: roleRow?.loja_id ?? null,
    motoristaId: roleRow?.motorista_id ?? null,
    loading: false,
  });
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  supabase.auth.onAuthStateChange((event, session) => {
    // Defer: chamar o Supabase dentro do callback pode travar o lock de auth.
    setTimeout(() => { void applySession(session, event === "SIGNED_OUT"); }, 0);
  });
  supabase.auth.getSession().then(({ data: { session } }) => {
    void applySession(session);
  });
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, () => state, () => initialState);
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

/**
 * Login aguardando a sessão + papel estarem no estado compartilhado.
 *
 * Antes a tela chamava signInWithPassword e navegava na hora: o estado
 * ainda era { loading: false, session: null } (resolvido no carregamento
 * inicial) porque o onAuthStateChange é adiado com setTimeout. A rota "/"
 * via "sem sessão" e devolvia para /auth, remontando o formulário (flash
 * + e-mail resetado). Na segunda tentativa a sessão já estava no estado
 * e entrava. Aqui loading=true durante a transição faz as guardas
 * esperarem, e só retornamos com sessão e papel aplicados.
 */
export async function signIn(email: string, password: string) {
  start();
  const prev = state;
  setState({ ...state, loading: true });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    setState({ ...prev, loading: false });
    throw error;
  }
  await applySession(data.session);
  return data.session;
}

/** Logout limpando o estado antes de navegar (sem flash de volta). */
export async function signOut() {
  applySeq++;
  setState({ session: null, user: null, role: null, lojaId: null, motoristaId: null, loading: false });
  await supabase.auth.signOut();
}
