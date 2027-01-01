import type { ReactNode } from "react";
import { IconLocal, IconRota } from "@/components/icones";
import { chaveMapa, montarSrcMapa } from "@/lib/mapa-src";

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
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#c5221f] text-xs font-semibold text-white shadow"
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
  identidade,
  vazioTitulo = "Nenhuma rota ativa",
  vazioTexto = "Quando um motorista iniciar uma rota, a posição aparece aqui.",
  className = "",
  tamanho = "padrao",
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
  /** Id da entrega exibida: trocar remonta o iframe e carrega a rota nova. */
  identidade?: string | null;
  vazioTitulo?: string;
  vazioTexto?: string;
  className?: string;
  /** Compacto: painel da Operação, sem dominar a tela. */
  tamanho?: "padrao" | "compacto";
}) {
  const temPonto = Boolean(origem || destino || consulta);

  const src = montarSrcMapa({ origem, destino, consulta });
  // Key nova a cada rota selecionada: sem isso o iframe reaproveitado
  // podia seguir mostrando a rota anterior ao trocar no seletor.
  const chaveIframe = chaveMapa(identidade, { origem, destino, consulta });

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
        <div className={`flex flex-1 flex-col items-center justify-center gap-1.5 bg-[radial-gradient(oklch(0.42_0.03_72/7%)_1px,transparent_1.1px)] bg-[size:18px_18px] p-4 text-center text-muted-foreground ${tamanho === "compacto" ? "min-h-44 sm:min-h-52 lg:min-h-64" : "min-h-52 sm:min-h-72 lg:min-h-[26rem] lg:gap-2 lg:p-6"}`}>
          <IconRota className="h-7 w-7 text-bronze/70" />
          <p className="text-sm font-medium text-foreground">{vazioTitulo}</p>
          <p className="text-xs">{vazioTexto}</p>
        </div>
      ) : (
        <iframe
          key={chaveIframe}
          title={titulo}
          src={src}
          className={`w-full min-w-0 max-w-full shrink-0 border-0 ${tamanho === "compacto" ? "h-44 sm:h-52 lg:h-64 xl:h-72" : "h-60 sm:h-80 lg:h-[26rem]"}`}
          loading="eager"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}
      {temPonto && legenda}
      {rodape}
    </section>
  );
}
