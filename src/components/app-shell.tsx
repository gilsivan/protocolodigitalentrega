import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Package, Truck, Store, Users, LayoutDashboard, FileText, LogOut, ClipboardList, History, Navigation } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

interface NavItem { to: string; label: string; icon: typeof Package; }

const NAV: Record<AppRole, NavItem[]> = {
  admin: [
    { to: "/app", label: "Operação", icon: LayoutDashboard },
    { to: "/app/entregas", label: "Entregas", icon: Package },
    { to: "/app/lojas", label: "Lojas", icon: Store },
    { to: "/app/motoristas", label: "Motoristas", icon: Truck },
    { to: "/app/usuarios", label: "Usuários", icon: Users },
    { to: "/app/relatorios", label: "Relatórios", icon: FileText },
  ],
  loja: [
    { to: "/app", label: "Operação", icon: LayoutDashboard },
    { to: "/app/entregas", label: "Entregas", icon: Package },
    { to: "/app/entregas/nova", label: "Nova Entrega", icon: ClipboardList },
    { to: "/app/relatorios", label: "Relatórios", icon: FileText },
  ],
  motorista: [
    { to: "/app", label: "Pendentes", icon: Package },
    { to: "/app/mapa", label: "Rota Ativa", icon: Navigation },
    { to: "/app/historico", label: "Histórico", icon: History },
  ],
};

export function AppShell({ role, userEmail, lojaId, motoristaId, children }: {
  role: AppRole;
  userEmail?: string;
  lojaId?: string | null;
  motoristaId?: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const items = NAV[role];

  async function signOut() {
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  // Identificação do portal: papel + nome da loja/motorista da própria conta.
  // A leitura respeita a RLS existente (cada papel só enxerga o seu registro);
  // se o nome não vier, o portal aparece sozinho, sem inventar dado.
  const { data: portalName } = useQuery({
    queryKey: ["portal-name", role, lojaId ?? motoristaId ?? null],
    enabled: (role === "loja" && !!lojaId) || (role === "motorista" && !!motoristaId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (role === "loja" && lojaId) {
        const { data } = await supabase.from("lojas").select("nome_fantasia").eq("id", lojaId).maybeSingle();
        return data?.nome_fantasia ?? null;
      }
      if (role === "motorista" && motoristaId) {
        const { data } = await supabase.from("motoristas").select("nome").eq("id", motoristaId).maybeSingle();
        return data?.nome ?? null;
      }
      return null;
    },
  });

  const portalLabel = { admin: "Portal do Administrador", loja: "Portal da Loja", motorista: "Portal do Motorista" }[role];
  const portalTitle = portalName ? `${portalLabel} · ${portalName}` : portalLabel;

  useEffect(() => {
    const previous = document.title;
    document.title = `${portalTitle} — PDE`;
    return () => { document.title = previous; };
  }, [portalTitle]);

  return (
    <div className="min-h-screen flex bg-background print:block print:min-h-0">
      {/* Sidebar */}
      <aside
        className={cn(
          "print:hidden fixed inset-y-0 left-0 z-50 flex h-dvh w-60 max-w-[85vw] shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="shrink-0 border-b border-sidebar-border px-5 pb-5 pt-6">
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-sidebar-primary">PDE</div>
          <div className="mt-2 font-serif text-[19px] font-medium leading-tight">Protocolo Digital<br />de Entrega</div>
          <div className="mt-3 border-t border-sidebar-border pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sidebar-primary">{portalLabel}</div>
            {portalName && <div className="mt-0.5 break-words text-[13px] font-medium leading-snug text-sidebar-foreground">{portalName}</div>}
          </div>
        </div>
        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
          {items.map((it) => {
            const active = pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to));
            const Icon = it.icon;
            return (
              <Link
                key={it.to}
                to={it.to}
                onClick={() => setOpen(false)}
                className={cn(
                  "relative flex min-h-10 items-center gap-3 rounded-[3px] px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:bg-sidebar-primary"
                    : "text-sidebar-foreground/72 hover:bg-sidebar-accent/55 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-80" />
                {it.label}
              </Link>
            );
          })}
        </nav>
        <div className="shrink-0 border-t border-sidebar-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="px-3 py-2">
            <div className="break-words text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">{portalTitle}</div>
            <div className="mt-0.5 break-all text-xs leading-snug text-sidebar-foreground/90">{userEmail}</div>
          </div>
          <button
            onClick={signOut}
            className="flex min-h-11 w-full items-center gap-2 rounded-[3px] px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>

      {open && <div className="print:hidden fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="print:hidden sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background px-4 lg:px-8">
          <button
            className="rounded-[3px] p-2 hover:bg-muted lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Menu"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium lg:hidden">{portalTitle}</span>
            <span className="hidden text-[13px] text-muted-foreground lg:block">
              <span className="font-medium text-foreground">{portalTitle}</span>
              <span aria-hidden="true"> · </span>
              {items.find((it) => pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to)))?.label ?? "Operação"}
            </span>
          </div>
          <div className="hidden text-right lg:block">
            <div className="micro-label">{portalLabel}</div>
            <div className="max-w-56 truncate text-xs text-muted-foreground">{userEmail}</div>
          </div>
        </header>
        <main className={cn("mx-auto w-full max-w-[1440px] flex-1 overflow-x-hidden px-4 py-5 lg:px-8 lg:py-7 print:max-w-none print:overflow-visible print:p-0", role === "motorista" && "pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-7")}>{children}</main>
      </div>

      {/* Bottom nav — motorista only on mobile */}
      {role === "motorista" && (
        <nav className="print:hidden fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Navegação do motorista">
          <div className="grid grid-cols-3">
            {items.map((it) => {
              const active = pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to));
              const Icon = it.icon;
              return (
                <Link key={it.to} to={it.to}
                  className={cn(
                    "relative flex min-h-14 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium",
                    active ? "text-foreground before:absolute before:inset-x-8 before:top-0 before:h-[2px] before:bg-bronze" : "text-muted-foreground"
                  )}>
                  <Icon className="w-5 h-5" />
                  {it.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
