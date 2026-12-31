import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { IconHistorico, IconLoja, IconMotorista, IconNovaEntrega, IconDocumento, IconOperacao, IconPendentes, IconProtocolo, IconRelatorio, IconRota, IconSair, IconSeloPde, IconUsuarios } from "@/components/icones";
import type { ComponentType, SVGProps } from "react";
import { supabase } from "@/integrations/supabase/client";
import { signOut as authSignOut, type AppRole } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinksLegais } from "@/components/pagina-legal";
import { gruposDoPapel, itensDoPapel } from "@/lib/nav-grupos";

const ICONE_POR_ROTA: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  "/app": IconOperacao,
  "/app/entregas": IconProtocolo,
  "/app/entregas/nova": IconNovaEntrega,
  "/app/lojas": IconLoja,
  "/app/motoristas": IconMotorista,
  "/app/usuarios": IconUsuarios,
  "/app/relatorios": IconRelatorio,
  "/app/configuracoes": IconDocumento,
  "/app/mapa": IconRota,
  "/app/historico": IconHistorico,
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
  const grupos = gruposDoPapel(role);
  const items = itensDoPapel(role);
  // Item ativo: o de rota mais longa que casa (Nova Entrega não acende
  // Entregas junto). Motorista não tem item Entregas: lista/detalhe
  // pertencem ao fluxo de Pendentes.
  const activeTo = items
    .filter((it) => pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to)))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to
    ?? (role === "motorista" && pathname.startsWith("/app/entregas") ? "/app" : undefined);

  async function signOut() {
    await authSignOut();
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
    document.title = `${portalTitle} · PDE`;
    return () => { document.title = previous; };
  }, [portalTitle]);

  return (
    <div className="min-h-screen flex bg-background print:block print:min-h-0">
      {/* Sidebar */}
      <aside
        className={cn(
          "print:hidden fixed inset-y-0 left-0 z-50 flex h-dvh w-60 max-w-[85vw] shrink-0 flex-col bg-sidebar text-sidebar-foreground shadow-lg lg:shadow-none transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="shrink-0 border-b border-sidebar-border px-5 pb-5 pt-6">
          <div className="flex items-center gap-2.5 text-sidebar-primary"><IconSeloPde className="h-7 w-7" /><span className="text-[11px] font-semibold uppercase tracking-[0.22em]">PDE</span></div>
          <div className="mt-2 font-serif text-[19px] font-medium leading-tight">Protocolo Digital<br />de Entrega</div>
          <div className="mt-3 border-t border-sidebar-border pt-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sidebar-primary">{portalLabel}</div>
            {portalName && <div className="mt-0.5 break-words text-[13px] font-medium leading-snug text-sidebar-foreground">{portalName}</div>}
          </div>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
          {grupos.map((grupo, indice) => (
            <div key={grupo.label} className={indice > 0 ? "mt-5" : undefined} role="group" aria-label={grupo.label}>
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/45">
                {grupo.label}
              </div>
              <div className="space-y-0.5">
                {grupo.items.map((it) => {
                  const active = it.to === activeTo;
                  const Icon = it.label === "Pendentes" ? IconPendentes : ICONE_POR_ROTA[it.to] ?? IconOperacao;
                  return (
                    <Link
                      key={it.to}
                      to={it.to}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-150",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_0_1px_0_oklch(1_0_0/8%)]"
                          : "text-sidebar-foreground/72 hover:bg-sidebar-accent/55 hover:text-sidebar-foreground"
                      )}
                    >
                      <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-sidebar-primary" : "opacity-75")} />
                      {it.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t border-sidebar-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="px-3 py-2">
            <div className="break-words text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">{portalTitle}</div>
            <div className="mt-0.5 text-xs leading-snug text-sidebar-foreground/90" title={userEmail}>
              {userEmail?.includes("@") ? (
                <>
                  <span className="block truncate">{userEmail.split("@")[0]}</span>
                  <span className="block truncate text-sidebar-foreground/60">@{userEmail.split("@").slice(1).join("@")}</span>
                </>
              ) : userEmail}
            </div>
          </div>
          <div className="px-3 pb-1 text-[11px] text-sidebar-foreground/60"><LinksLegais /></div>
          <button
            onClick={signOut}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            <IconSair className="h-4 w-4" /> Sair
          </button>
        </div>
      </aside>

      {open && <div className="print:hidden fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="print:hidden sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-sm lg:px-8">
          <button
            className="rounded-xl p-2 hover:bg-muted lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Menu"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium lg:hidden">{portalTitle}</span>
            <span className="hidden truncate text-[13px] text-muted-foreground lg:block">
              <span className="font-medium text-foreground">{portalTitle}</span>
              <span aria-hidden="true"> · </span>
              {items.find((it) => it.to === activeTo)?.label ?? "Operação"}
            </span>
          </div>
          <div className="hidden text-right lg:block">
            <div className="micro-label">{portalLabel}</div>
            <div className="max-w-56 truncate text-xs text-muted-foreground">{userEmail}</div>
          </div>
        </header>
        <main className={cn("mx-auto w-full max-w-[1440px] flex-1 overflow-x-hidden px-4 py-5 lg:px-8 lg:py-7 print:max-w-none print:overflow-visible print:p-0", role === "motorista" && "pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-7")}>{children}</main>
      </div>

      {/* Bottom nav: motorista only on mobile */}
      {role === "motorista" && (
        <nav className="print:hidden fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 shadow-[0_-6px_20px_-12px_oklch(0.32_0.03_70/35%)] backdrop-blur-sm pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Navegação do motorista">
          <div className="grid grid-cols-3">
            {items.map((it) => {
              const active = it.to === activeTo;
              const Icon = it.label === "Pendentes" ? IconPendentes : ICONE_POR_ROTA[it.to] ?? IconOperacao;
              return (
                <Link key={it.to} to={it.to}
                  className={cn(
                    "relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium",
                    active ? "text-foreground" : "text-muted-foreground"
                  )}>
                  <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-bronze/15 text-bronze")}>
                    <Icon className="h-5 w-5" />
                  </span>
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
