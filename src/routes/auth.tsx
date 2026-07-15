import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Package, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Protocolo Digital de Entregas" },
      { name: "description", content: "Acesse sua conta no Protocolo Digital de Entregas." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Conta criada. Solicite ao administrador a atribuição de perfil.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      router.navigate({ to: "/", replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao autenticar";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Brand side */}
      <div className="hidden lg:flex flex-col justify-between bg-sidebar text-sidebar-foreground p-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-sidebar-primary flex items-center justify-center">
            <Package className="w-6 h-6 text-sidebar-primary-foreground" />
          </div>
          <div>
            <div className="font-semibold text-lg leading-tight">Protocolo Digital</div>
            <div className="text-xs opacity-70">Gestão de Entregas SaaS</div>
          </div>
        </div>
        <div className="space-y-6">
          <h1 className="text-4xl font-bold leading-tight">
            Substitua o papel.<br />
            <span className="text-sidebar-primary">Digitalize suas entregas.</span>
          </h1>
          <p className="opacity-80 max-w-md">
            Protocolo eletrônico, assinatura digital, evidências fotográficas, rastreamento GPS
            e confirmação segura pelo cliente — tudo em uma única plataforma.
          </p>
          <ul className="space-y-2 text-sm opacity-90">
            <li>✓ Protocolo único por entrega</li>
            <li>✓ Rastreamento em tempo real</li>
            <li>✓ Confirmação pelo cliente com link seguro</li>
            <li>✓ Relatórios e auditoria completa</li>
          </ul>
        </div>
        <div className="text-xs opacity-60">© Protocolo Digital de Entregas</div>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <Package className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <div className="font-semibold">Protocolo Digital</div>
              <div className="text-xs text-muted-foreground">Gestão de Entregas</div>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-foreground">
            {mode === "login" ? "Bem-vindo de volta" : "Criar conta"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === "login" ? "Acesse sua conta para continuar" : "Registre-se para começar"}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">E-mail</label>
              <input
                type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full h-11 px-3 rounded-md border bg-card focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="voce@empresa.com"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Senha</label>
              <input
                type="password" required minLength={6} value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full h-11 px-3 rounded-md border bg-card focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit" disabled={loading}
              className="w-full h-11 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary-hover transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === "login" ? "Entrar" : "Criar conta"}
            </button>
          </form>

          <div className="mt-4 text-sm text-muted-foreground text-center">
            {mode === "login" ? (
              <>Não tem conta? <button className="text-primary font-medium hover:underline" onClick={() => setMode("signup")}>Registre-se</button></>
            ) : (
              <>Já tem conta? <button className="text-primary font-medium hover:underline" onClick={() => setMode("login")}>Entrar</button></>
            )}
          </div>

          <div className="mt-8 rounded-lg bg-muted p-4 text-xs text-muted-foreground">
            <div className="font-medium text-foreground mb-1">Primeiro acesso?</div>
            Após registrar-se, um administrador precisa atribuir seu perfil (Administrador, Loja ou Motorista) para você acessar o sistema.
          </div>
        </div>
      </div>
    </div>
  );
}
