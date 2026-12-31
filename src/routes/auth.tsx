import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { signIn, useAuth } from "@/lib/auth";
import { Loader2 } from "lucide-react";
import { IconSeloPde } from "@/components/icones";
import { LinksLegais } from "@/components/pagina-legal";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar · Protocolo Digital de Entregas" },
      { name: "description", content: "Acesse sua conta no Protocolo Digital de Entregas." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const router = useRouter();
  const { loading: authLoading, session } = useAuth();
  // E-mail sobrevive a remontagem da tela (nunca a senha).
  const [email, setEmail] = useState(() =>
    typeof window === "undefined" ? "" : (sessionStorage.getItem("pde:auth-email") ?? ""),
  );
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Já autenticado (ex.: voltou para /auth com sessão válida): entra direto,
  // sem exigir um segundo clique.
  useEffect(() => {
    if (!authLoading && session && !loading) {
      router.navigate({ to: "/", replace: true });
    }
  }, [authLoading, session, loading, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    sessionStorage.setItem("pde:auth-email", email.trim());
    try {
      // Aguarda sessão + papel no estado compartilhado antes de navegar:
      // navegar antes fazia "/" devolver para /auth (flash, form resetado)
      // e só o segundo clique entrava.
      await signIn(email.trim(), password);
      await router.navigate({ to: "/", replace: true });
      // Mantém o botão desabilitado até a tela sair (sem flash de volta).
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "";
      toast.error(
        /invalid login credentials/i.test(raw)
          ? "E-mail ou senha incorretos."
          : raw || "Erro ao autenticar. Tente novamente.",
      );
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(380px,5fr)_7fr]">
      <aside className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground shadow-lg lg:flex xl:p-14">
        <div>
          <div className="flex items-center gap-3 text-sidebar-primary"><IconSeloPde className="h-9 w-9" /><span className="text-[11px] font-semibold uppercase tracking-[0.22em]">PDE</span></div>
          <h1 className="mt-4 max-w-sm font-serif text-4xl font-medium leading-[1.08]">
            Protocolo Digital de Entrega
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-sidebar-foreground/70">
            Registro operacional de entregas, do despacho à confirmação do recebedor.
          </p>
        </div>
        <dl className="border-t border-sidebar-border text-sm">
          {[
            ["Protocolo", "Identificação única por entrega"],
            ["Assinatura", "Coleta no ato do recebimento"],
            ["Evidência", "Foto e ocorrência registradas"],
            ["GPS", "Posição no início e no fim da rota"],
            ["Confirmação", "Validação pública por link ou QR"],
          ].map(([term, desc]) => (
            <div key={term} className="grid grid-cols-[110px_1fr] gap-4 border-b border-sidebar-border py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/60">{term}</dt>
              <dd className="text-sidebar-foreground/85">{desc}</dd>
            </div>
          ))}
        </dl>
        <div className="text-[11px] uppercase tracking-[0.14em] text-sidebar-foreground/45">Acesso interno · uso operacional</div>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 lg:px-12">
        <div className="w-full max-w-[420px]">
          <div className="mb-10 lg:hidden">
            <div className="flex items-center gap-2.5 text-bronze"><IconSeloPde className="h-8 w-8" /><span className="text-[11px] font-semibold uppercase tracking-[0.22em]">PDE</span></div>
            <div className="mt-2 font-serif text-2xl font-medium leading-tight">Protocolo Digital de Entrega</div>
          </div>

          <p className="micro-label">Identificação</p>
          <h2 className="mt-2 font-serif text-3xl font-medium text-foreground">Acesso ao sistema</h2>
          <p className="mt-2 text-sm text-muted-foreground">Informe suas credenciais de operação.</p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="auth-email" className="micro-label">E-mail</label>
              <input
                id="auth-email"
                type="email" required value={email} autoComplete="email" disabled={loading}
                onChange={(e) => { setEmail(e.target.value); sessionStorage.setItem("pde:auth-email", e.target.value); }}
                className="campo mt-1.5 h-11 w-full px-3"
                placeholder="voce@empresa.com"
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="micro-label">Senha</label>
              <input
                id="auth-password"
                type="password" required minLength={6} value={password} autoComplete="current-password" disabled={loading}
                onChange={(e) => setPassword(e.target.value)}
                className="campo mt-1.5 h-11 w-full px-3"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit" disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[11px] bg-primary font-medium text-primary-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-primary-hover hover:shadow-md disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? "Entrando…" : "Entrar"}
            </button>
          </form>

          <div className="mt-10 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
            <p className="micro-label">Portais de acesso</p>
            <p className="mt-1.5 text-[13px] text-foreground">
              Portal do Administrador · Portal da Loja · Portal do Motorista
            </p>
            <p className="mt-2">
              <span className="font-semibold uppercase tracking-[0.1em] text-foreground">Acesso restrito.</span>{" "}
              O portal é definido pela sua conta. Contas de loja e motorista são criadas
              pelo administrador; para solicitar acesso, procure o gestor da sua operação.
            </p>
            <p className="mt-3"><LinksLegais /></p>
          </div>
        </div>
      </main>
    </div>
  );
}
