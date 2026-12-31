import type { ReactNode } from "react";
import { IconRota } from "@/components/icones";

/**
 * Mapa único do PDE — mesma apresentação em todas as superfícies
 * (motorista, admin, loja e cliente): embed do Google Maps em painel,
 * altura h-64, rodapé opcional com contexto. `consulta` é o endereço
 * completo ou "lat,lng" do ponto em foco; sem consulta, estado vazio
 * honesto no mesmo desenho.
 */
export function MapaEntrega({
  titulo,
  consulta,
  cabecalho,
  rodape,
  vazioTitulo = "Nenhuma rota ativa",
  vazioTexto = "Quando um motorista iniciar uma rota, a posição aparece aqui.",
  className = "",
}: {
  titulo: string;
  consulta: string | null;
  cabecalho?: ReactNode;
  rodape?: ReactNode;
  vazioTitulo?: string;
  vazioTexto?: string;
  className?: string;
}) {
  return (
    <section className={`painel flex min-w-0 max-w-full flex-col overflow-hidden ${className}`} aria-label={titulo}>
      {cabecalho}
      {consulta ? (
        <iframe
          title={titulo}
          src={`https://www.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`}
          className="h-64 w-full min-w-0 max-w-full flex-1 border-0"
          loading="lazy"
        />
      ) : (
        <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-1.5 bg-[radial-gradient(oklch(0.42_0.03_72/7%)_1px,transparent_1.1px)] bg-[size:18px_18px] p-4 text-center text-muted-foreground sm:min-h-48 lg:min-h-64 lg:gap-2 lg:p-6">
          <IconRota className="h-7 w-7 text-bronze/70" />
          <p className="text-sm font-medium text-foreground">{vazioTitulo}</p>
          <p className="text-xs">{vazioTexto}</p>
        </div>
      )}
      {rodape}
    </section>
  );
}
