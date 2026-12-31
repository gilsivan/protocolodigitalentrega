import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { IconSeloPde } from "@/components/icones";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Protocolo Digital de Entregas" },
      { name: "description", content: "Acesse sua conta no Protocolo Digital de Entregas." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.navigate({ to: "/", replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao autenticar";
      toast.error(msg);
    } finally {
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
                type="email" required value={email} autoComplete="email"
                onChange={(e) => setEmail(e.target.value)}
                className="campo mt-1.5 h-11 w-full px-3"
                placeholder="voce@empresa.com"
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="micro-label">Senha</label>
              <input
                id="auth-password"
                type="password" required minLength={6} value={password} autoComplete="current-password"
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
              Entrar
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
          </div>
        </div>
      </main>
    </div>
  );
}
