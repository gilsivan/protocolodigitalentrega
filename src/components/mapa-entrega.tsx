import type { ReactNode } from "react";
import { IconLocal, IconRota } from "@/components/icones";

/**
 * Mapa único do PDE: Google Maps embutido, mesma apresentação em
 * todas as superfícies (motorista, admin, loja e cliente).
 *
 * Com posição do motorista e endereço do destino, usa o embed de
 * direções (saddr = motorista, daddr = destino): o Google desenha a
 * rota de rua e marca A na origem e B no destino. A legenda abaixo
 * do mapa diz quem é quem: A motorista, B destino.
 * Só destino ou só ponto: pino único com q= e legenda própria.
 */

function seloLetra(letra: string) {
  return (
    <span
      aria-hidden="true"
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#c5221f] text-[11px] font-semibold text-white shadow"
    >
      {letra}
    </span>
  );
}

export function MapaEntrega({
  titulo,
  consulta,
  rotuloConsulta,
  tipoConsulta = "registro",
  origem,
  rotuloOrigem = "Motorista",
  destino,
  rotuloDestino = "Destino",
  cabecalho,
  rodape,
  vazioTitulo = "Nenhuma rota ativa",
  vazioTexto = "Quando um motorista iniciar uma rota, a posição aparece aqui.",
  className = "",
}: {
  titulo: string;
  /** Pino único: endereço completo ou "lat,lng". Ignorado se origem/destino vierem. */
  consulta?: string | null;
  rotuloConsulta?: string;
  tipoConsulta?: "motorista" | "destino" | "registro";
  /** Posição do motorista, "lat,lng": vira o ponto A da rota. */
  origem?: string | null;
  rotuloOrigem?: string;
  /** Endereço do cliente: vira o ponto B da rota. */
  destino?: string | null;
  rotuloDestino?: string;
  cabecalho?: ReactNode;
  rodape?: ReactNode;
  vazioTitulo?: string;
  vazioTexto?: string;
  className?: string;
}) {
  const temPonto = Boolean(origem || destino || consulta);

  const src =
    origem && destino
      ? `https://www.google.com/maps?saddr=${encodeURIComponent(origem)}&daddr=${encodeURIComponent(destino)}&output=embed`
      : destino
        ? `https://www.google.com/maps?q=${encodeURIComponent(destino)}&output=embed`
        : origem
          ? `https://www.google.com/maps?q=${encodeURIComponent(origem)}&output=embed`
          : consulta
            ? `https://www.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`
            : null;

  const legenda =
    origem && destino ? (
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          {seloLetra("A")}
          <span className="truncate">
            <span className="font-medium text-foreground">A: {rotuloOrigem}</span>, posição ao vivo
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          {seloLetra("B")}
          <span className="truncate">
            <span className="font-medium text-foreground">B: {rotuloDestino}</span>: {destino}
          </span>
        </span>
      </div>
    ) : destino ? (
      <p className="flex min-w-0 items-center gap-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <IconLocal className="h-3.5 w-3.5 shrink-0 text-foreground" />
        <span className="truncate">
          <span className="font-medium text-foreground">{rotuloDestino}</span>: {destino}
        </span>
      </p>
    ) : origem || rotuloConsulta ? (
      <p className="flex min-w-0 items-center gap-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <IconLocal className="h-3.5 w-3.5 shrink-0 text-foreground" />
        <span className="truncate">
          <span className="font-medium text-foreground">{origem ? rotuloOrigem : rotuloConsulta}</span>
          {origem || tipoConsulta === "motorista" ? ", posição ao vivo" : ""}
        </span>
      </p>
    ) : null;

  return (
    <section className={`painel flex min-w-0 max-w-full flex-col overflow-hidden ${className}`} aria-label={titulo}>
      {cabecalho}
      {!temPonto || !src ? (
        <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-1.5 bg-[radial-gradient(oklch(0.42_0.03_72/7%)_1px,transparent_1.1px)] bg-[size:18px_18px] p-4 text-center text-muted-foreground sm:min-h-48 lg:min-h-64 lg:gap-2 lg:p-6">
          <IconRota className="h-7 w-7 text-bronze/70" />
          <p className="text-sm font-medium text-foreground">{vazioTitulo}</p>
          <p className="text-xs">{vazioTexto}</p>
        </div>
      ) : (
        <iframe
          title={titulo}
          src={src}
          className="h-64 w-full min-w-0 max-w-full shrink-0 border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}
      {temPonto && legenda}
      {rodape}
    </section>
  );
}
