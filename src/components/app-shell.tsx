import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Package, Truck, Store, Users, LayoutDashboard, FileText, LogOut, AlertTriangle, MapPin, ClipboardList, History, Navigation } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { useState } from "react";

interface NavItem { to: string; label: string; icon: typeof Package; }

const NAV: Record<AppRole, NavItem[]> = {
  admin: [
    { to: "/app", label: "Dashboard", icon: LayoutDashboard },
    { to: "/app/entregas", label: "Entregas", icon: Package },
    { to: "/app/lojas", label: "Lojas", icon: Store },
    { to: "/app/motoristas", label: "Motoristas", icon: Truck },
    { to: "/app/usuarios", label: "Usuários", icon: Users },
    { to: "/app/relatorios", label: "Relatórios", icon: FileText },
  ],
  loja: [
    { to: "/app", label: "Dashboard", icon: LayoutDashboard },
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

export function AppShell({ role, userEmail, children }: { role: AppRole; userEmail?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const items = NAV[role];

  async function signOut() {
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  const roleLabel = { admin: "Administrador", loja: "Loja", motorista: "Motorista" }[role];

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:static inset-y-0 left-0 z-40 w-64 bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="h-16 flex items-center gap-2 px-5 border-b border-sidebar-border">
          <div className="w-9 h-9 rounded-lg bg-sidebar-primary flex items-center justify-center">
            <Package className="w-5 h-5 text-sidebar-primary-foreground" />
          </div>
          <div>
            <div className="font-semibold leading-tight">Protocolo Digital</div>
            <div className="text-[11px] opacity-70">Gestão de Entregas</div>
          </div>
        </div>
        <nav className="p-3 space-y-1">
          {items.map((it) => {
            const active = pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to));
            const Icon = it.icon;
            return (
              <Link
                key={it.to}
                to={it.to}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                )}
              >
                <Icon className="w-4 h-4" />
                {it.label}
              </Link>
            );
          })}
        </nav>
        <div className="absolute bottom-0 inset-x-0 p-3 border-t border-sidebar-border">
          <div className="px-3 py-2 mb-2">
            <div className="text-xs opacity-70">{roleLabel}</div>
            <div className="text-sm truncate">{userEmail}</div>
          </div>
          <button
            onClick={signOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b bg-card flex items-center gap-3 px-4 lg:px-6 sticky top-0 z-20">
          <button
            className="lg:hidden p-2 rounded-md hover:bg-muted"
            onClick={() => setOpen(true)}
            aria-label="Menu"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex-1" />
          <div className="text-sm text-muted-foreground hidden sm:block">
            {roleLabel}
          </div>
        </header>
        <main className={cn("flex-1 p-4 lg:p-6 overflow-x-hidden", role === "motorista" && "pb-24 lg:pb-6")}>{children}</main>
      </div>

      {/* Bottom nav — motorista only on mobile */}
      {role === "motorista" && (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t lg:hidden">
          <div className="grid grid-cols-3">
            {items.map((it) => {
              const active = pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to));
              const Icon = it.icon;
              return (
                <Link key={it.to} to={it.to}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium",
                    active ? "text-primary" : "text-muted-foreground"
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
