import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { IconSeloPde } from "@/components/icones";

export function LinksLegais({ className = "" }: { className?: string }) {
  return (
    <span className={className}>
      <Link to="/termos" className="underline underline-offset-2 hover:text-foreground">Termos de uso</Link>
      <span aria-hidden="true"> · </span>
      <Link to="/privacidade" className="underline underline-offset-2 hover:text-foreground">Privacidade e LGPD</Link>
    </span>
  );
}

export function PaginaLegal({ titulo, resumo, children }: { titulo: string; resumo: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-5">
        <header>
          <p className="micro-label flex items-center gap-2">
            <IconSeloPde className="h-6 w-6 text-bronze" /> PDE · Protocolo Digital de Entrega
          </p>
          <h1 className="mt-2 font-serif text-[32px] font-medium leading-tight">{titulo}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{resumo}</p>
          <p className="mt-2 text-xs text-muted-foreground">Vigência a partir de 31/12/2026.</p>
        </header>
        <article className="painel space-y-7 p-5 text-sm leading-relaxed md:p-7">{children}</article>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs text-muted-foreground">
          <span>Protocolo Digital de Entrega · Uso interno</span>
          <LinksLegais />
        </footer>
      </div>
    </main>
  );
}

export function SecaoLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-serif text-xl font-medium">{titulo}</h2>
      <div className="space-y-2 text-muted-foreground [&_strong]:text-foreground">{children}</div>
    </section>
  );
}
