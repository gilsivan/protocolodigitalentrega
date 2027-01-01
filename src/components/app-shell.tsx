import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { IconHistorico, IconHodometro, IconMais, IconLoja, IconMotorista, IconNovaEntrega, IconNotificacao, IconDocumento, IconOperacao, IconPendentes, IconProtocolo, IconRelatorio, IconRota, IconSair, IconUsuarios, LogoNuvilla } from "@/components/icones";
import type { ComponentType, SVGProps } from "react";
import { supabase } from "@/integrations/supabase/client";
import { signOut as authSignOut, type AppRole } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinksLegais } from "@/components/pagina-legal";
import { gruposDoPapel, gruposMobileMais, itensDoPapel, itensMobilePrincipais } from "@/lib/nav-grupos";
import { processarPushPendentes } from "@/lib/push-automatico";
import { ehAppNativo } from "@/lib/nativo";
import { permissaoPushWeb, pushWebConfigurado, registrarPushWeb } from "@/lib/push-web";

const ICONE_POR_ROTA: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  "/app": IconOperacao,
  "/app/entregas": IconProtocolo,
  "/app/entregas/nova": IconNovaEntrega, IconNotificacao,
  "/app/lojas": IconLoja,
  "/app/motoristas": IconMotorista,
  "/app/usuarios": IconUsuarios,
  "/app/relatorios": IconRelatorio,
  "/app/notificacoes": IconNotificacao,
  "/app/configuracoes": IconDocumento,
  "/app/mapa": IconRota,
  "/app/historico": IconHistorico,
  "/app/jornada-km": IconHodometro,
  "/app/fechamento-km": IconHodometro, IconHodometro,
};

export function AppShell({ role, userId, userEmail, lojaId, motoristaId, children }: {
  role: AppRole;
  userId?: string | null;
  userEmail?: string;
  lojaId?: string | null;
  motoristaId?: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [maisAberto, setMaisAberto] = useState(false);
  const maisButtonRef = useRef<HTMLButtonElement>(null);
  const fecharMaisRef = useRef<HTMLButtonElement>(null);
  const grupos = gruposDoPapel(role);
  const items = itensDoPapel(role);
  // Item ativo: o de rota mais longa que casa (Nova Entrega não acende
  // Entregas junto). Motorista não tem item Entregas: lista/detalhe
  // pertencem ao fluxo de Pendentes.
  const activeTo = items
    .filter((it) => pathname === it.to || (it.to !== "/app" && pathname.startsWith(it.to)))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to
    ?? (role === "motorista" && pathname.startsWith("/app/entregas") ? "/app" : undefined);

  const itensMobile = itensMobilePrincipais(role);
  const gruposMais = gruposMobileMais(role);
  const rotasMais = gruposMais.flatMap((g) => g.items.map((i) => i.to));
  const maisAtivo = maisAberto || rotasMais.includes(activeTo ?? "");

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

  // Retry do push automático que ficou pendente (rede, navegador
  // fechado). Cada papel só processa os eventos das suas entregas.
  useEffect(() => {
    void processarPushPendentes();
  }, [role]);

  // Push no navegador: o pedido de permissão sai de um clique, nunca
  // automático na abertura. Some depois de concedido/negado ou sem
  // configuração Firebase Web.
  const [permissaoPush, setPermissaoPush] = useState<string>("indisponivel");
  useEffect(() => {
    if (!ehAppNativo() && pushWebConfigurado()) setPermissaoPush(permissaoPushWeb());
  }, []);
  async function ativarAvisos() {
    if (!userId) return;
    const ok = await registrarPushWeb(userId, { motoristaId, lojaId }, true);
    setPermissaoPush(ok ? "granted" : permissaoPushWeb());
  }

  useEffect(() => {
    if (!maisAberto) return;
    fecharMaisRef.current?.focus();
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      setMaisAberto(false);
      maisButtonRef.current?.focus();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [maisAberto]);

  useEffect(() => { setMaisAberto(false); }, [pathname]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${portalTitle} · PDE`;
    return () => { document.title = previous; };
  }, [portalTitle]);

  return (
    <div className="min-h-screen flex bg-background print:block print:min-h-0">
      {/* Sidebar */}
      <aside
        id="navegacao-principal"
        className={cn(
          "print:hidden sticky top-0 hidden h-dvh w-20 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex xl:w-60"
        )}
      >
        <div className="shrink-0 border-b border-sidebar-border px-5 pb-3 pt-4 md:px-3 md:pb-4 md:pt-5 md:text-center xl:px-5 xl:pb-3 xl:pt-4 xl:text-left">
          <div className="flex items-center gap-2.5 text-sidebar-primary md:justify-center xl:justify-start"><LogoNuvilla className="h-7 w-7" /><span className="text-xs font-semibold uppercase tracking-[0.22em] md:hidden xl:inline">PDE</span></div>
          <div className="mt-1.5 font-serif text-lg font-medium leading-tight md:hidden xl:block">Protocolo Digital<br />de Entrega</div>
          <div className="mt-1.5 md:hidden xl:block">
            <div className="truncate text-[11px] font-semibold uppercase leading-4 tracking-[0.16em] text-sidebar-primary">{portalLabel}</div>
            {portalName && <div className="truncate text-sm font-medium leading-5 text-sidebar-foreground" title={portalName}>{portalName}</div>}
          </div>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2" aria-label="Navegação principal">
          {grupos.map((grupo, indice) => (
            <div key={grupo.label} className={indice > 0 ? "mt-3" : undefined} role="group" aria-label={grupo.label}>
              <div className="px-3 pb-1 text-[11px] font-semibold uppercase leading-4 tracking-[0.18em] text-sidebar-foreground/45 md:hidden xl:block">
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
                      aria-current={active ? "page" : undefined}
                      aria-label={it.label}
                      title={it.label}
                      className={cn(
                        "relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-1.5 text-sm transition-all duration-150 md:justify-center md:px-2 xl:min-h-10 xl:justify-start xl:px-3 xl:py-1",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-[inset_0_1px_0_oklch(1_0_0/8%)]"
                          : "text-sidebar-foreground/72 hover:bg-sidebar-accent/55 hover:text-sidebar-foreground"
                      )}
                    >
                      <Icon className={cn("h-5 w-5 shrink-0", active ? "text-sidebar-primary" : "opacity-75")} />
                      <span className="md:hidden xl:inline">{it.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="shrink-0 border-t border-sidebar-border p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="px-3 py-1 md:hidden xl:block">
            <div className="truncate text-xs leading-4 text-sidebar-foreground/90" title={userEmail}>{userEmail}</div>
          </div>
          <div className="truncate whitespace-nowrap px-3 pb-0.5 text-[11px] leading-4 text-sidebar-foreground/60 md:hidden xl:block"><LinksLegais /></div>
          {permissaoPush === "default" && (
            <button
              onClick={ativarAvisos}
              className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground md:justify-center xl:min-h-10 xl:justify-start xl:py-1" aria-label="Ativar avisos de entrega" title="Ativar avisos de entrega"
            >
              <IconNotificacao className="h-4 w-4" /> <span className="md:hidden xl:inline">Ativar avisos</span>
            </button>
          )}
          <button
            onClick={signOut}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground md:justify-center xl:min-h-10 xl:justify-start xl:py-1" aria-label="Sair" title="Sair"
          >
            <IconSair className="h-4 w-4" /> <span className="md:hidden xl:inline">Sair</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="print:hidden sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-background/85 px-3 sm:h-14 sm:gap-3 sm:px-4 backdrop-blur-sm md:px-6 xl:px-8">
          <span className="flex shrink-0 items-center gap-2 md:hidden">
            <LogoNuvilla className="h-8 w-8" />
            <span className="text-sm font-bold tracking-[0.18em]">{role === "motorista" ? "PDE Motorista" : "PDE"}</span>
          </span>
          <div className="min-w-0 flex-1">
            {role !== "motorista" && <span className="block truncate text-sm font-medium xl:hidden">{portalTitle}</span>}
            <span className="hidden truncate text-sm font-medium xl:block">{items.find((it) => it.to === activeTo)?.label ?? "Operação"}</span>
          </div>
          {role === "loja" && pathname !== "/app/entregas/nova" && (
            <Link to="/app/entregas/nova" className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground md:hidden">
              <IconNovaEntrega className="h-4 w-4" /> Nova
            </Link>
          )}
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted md:hidden"
            aria-label="Sair"
            title="Sair"
          >
            <IconSair className="h-4 w-4" /> Sair
          </button>
        </header>
        <main className={cn("mx-auto w-full max-w-[1440px] flex-1 overflow-x-hidden px-3 py-3 sm:px-4 sm:py-5 md:px-6 md:py-6 xl:px-8 xl:py-7 print:max-w-none print:overflow-visible print:p-0", "pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-6 xl:pb-7")}>
          {children}
          {/* Conta e links legais só no fim da Jornada KM: nas outras
              telas do motorista o rodapé roubava altura do trabalho. */}
          {role === "motorista" && pathname === "/app/jornada-km" && (
            <footer className="mt-6 border-t pt-3 text-[11px] leading-4 text-muted-foreground md:hidden">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 truncate" title={userEmail}>{userEmail}</span>
                <span className="shrink-0 whitespace-nowrap"><LinksLegais /></span>
              </div>
              {permissaoPush === "default" && (
                <button onClick={ativarAvisos} className="mt-1 flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm text-foreground/85 hover:bg-muted">
                  <IconNotificacao className="h-4 w-4" /> Ativar avisos de entrega
                </button>
              )}
            </footer>
          )}
        </main>
      </div>

      {/* Navegação inferior do celular: sem menu sanduíche nem gaveta. */}
      <nav className="print:hidden fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 shadow-[0_-6px_20px_-12px_oklch(0.32_0.03_70/35%)] backdrop-blur-sm pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Navegação principal">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {itensMobile.map((it) => {
            const active = it.to === activeTo;
            const Icon = role === "motorista" && it.to === "/app" ? IconPendentes : ICONE_POR_ROTA[it.to] ?? IconOperacao;
            return (
              <Link key={it.to} to={it.to} aria-current={active ? "page" : undefined}
                className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0 px-1 py-1 text-[11px] font-medium leading-tight", active ? "text-foreground" : "text-muted-foreground")}>
                <span className={cn("flex h-6 w-11 items-center justify-center rounded-full transition-colors", active && "bg-bronze/15 text-bronze")}>
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="max-w-full truncate">{it.label}</span>
              </Link>
            );
          })}
          {role !== "motorista" && <button ref={maisButtonRef} type="button" onClick={() => setMaisAberto(true)}
            aria-expanded={maisAberto} aria-controls="folha-mais" aria-current={maisAtivo ? "page" : undefined}
            className={cn("flex min-h-12 min-w-0 flex-col items-center justify-center gap-0 px-1 py-1 text-[11px] font-medium leading-tight", maisAtivo ? "text-foreground" : "text-muted-foreground")}>
            <span className={cn("flex h-6 w-11 items-center justify-center rounded-full transition-colors", maisAtivo && "bg-bronze/15 text-bronze")}>
              <IconMais className="h-5 w-5" />
            </span>
            Mais
          </button>}
        </div>
      </nav>

      {maisAberto && role !== "motorista" && (
        <div className="print:hidden fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label="Fechar Mais" className="absolute inset-0 bg-black/45" onClick={() => { setMaisAberto(false); maisButtonRef.current?.focus(); }} />
          <section id="folha-mais" role="dialog" aria-modal="true" aria-label="Mais opções"
            className="absolute inset-x-0 bottom-0 max-h-[86dvh] overflow-y-auto rounded-t-3xl border-t bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 shadow-2xl">
            <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-muted-foreground/30" aria-hidden="true" />
            <div className="flex items-start gap-3 pb-3">
              <LogoNuvilla className="h-10 w-10 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{portalTitle}</div>
                <div className="truncate text-xs text-muted-foreground" title={userEmail}>{userEmail}</div>
              </div>
              <button ref={fecharMaisRef} type="button" onClick={() => { setMaisAberto(false); maisButtonRef.current?.focus(); }}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-lg text-muted-foreground hover:bg-muted" aria-label="Fechar">×</button>
            </div>
            {gruposMais.map((grupo) => (
              <div key={grupo.label} className="border-t py-2" role="group" aria-label={grupo.label}>
                <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{grupo.label}</div>
                {grupo.items.map((it) => {
                  const active = it.to === activeTo;
                  const Icon = ICONE_POR_ROTA[it.to] ?? IconOperacao;
                  return (
                    <Link key={it.to} to={it.to} aria-current={active ? "page" : undefined}
                      className={cn("flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm", active ? "bg-bronze/12 font-semibold text-foreground" : "text-foreground/85 hover:bg-muted")}>
                      <Icon className={cn("h-5 w-5 shrink-0", active && "text-bronze")} /> {it.label}
                    </Link>
                  );
                })}
              </div>
            ))}
            <div className="border-t py-2">
              {permissaoPush === "default" && (
                <button onClick={ativarAvisos} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-muted">
                  <IconNotificacao className="h-5 w-5 shrink-0" /> Ativar avisos de entrega
                </button>
              )}
              <div className="px-3 pt-2 text-[11px] text-muted-foreground"><LinksLegais /></div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
