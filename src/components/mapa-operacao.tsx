import { IconLocal, IconRota } from "@/components/icones";
import { MapaEntrega } from "@/components/mapa-entrega";
import { selecionarRotaMapa } from "@/lib/mapa-recentes";
import { useAgora, formatHa } from "@/lib/gps-ao-vivo";

interface EntregaMapa {
  id: string;
  status: string;
  cliente_nome?: string | null;
  numero_pedido?: string | number | null;
  endereco: string | null;
  cidade: string | null;
  estado: string | null;
  lat_inicial: number | null;
  lng_inicial: number | null;
  lat_entrega: number | null;
  lng_entrega: number | null;
  gps_lat_atual: number | null;
  gps_lng_atual: number | null;
  gps_atualizado_em: string | null;
  motoristas?: { nome: string | null } | null;
}

/**
 * Mapa da operação (admin/loja): mesma apresentação do mapa do
 * motorista (MapaEntrega). O alcance vem da RLS da consulta: a loja
 * recebe só as entregas dela, o admin recebe as de todas as lojas.
 *
 * O mapa não tem seletor próprio: quem troca a rota exibida é o
 * botão "Ver no mapa" nas Entregas recentes ao lado, que já lista
 * as entregas. Assim, com muitas rotas ativas, a tela não enche de
 * lista duplicada. A seleção vive na tela da Operação e fica
 * estável nas atualizações em tempo real; se a entrega selecionada
 * sair de rota, o mapa passa para a próxima.
 */
export function MapaOperacao({
  entregas,
  selecionadaId,
}: {
  entregas: EntregaMapa[];
  /** Rota escolhida nas Entregas recentes. */
  selecionadaId: string | null;
}) {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  const agora = useAgora(emRota.length > 0);

  const pontoDe = (e: EntregaMapa) => {
    const lat = e.status === "em_rota" ? e.gps_lat_atual ?? e.lat_inicial : e.lat_entrega ?? e.lat_inicial;
    const lng = e.status === "em_rota" ? e.gps_lng_atual ?? e.lng_inicial : e.lng_entrega ?? e.lng_inicial;
    return lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null;
  };
  const enderecoDe = (e: EntregaMapa) =>
    [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ") || null;

  const selecionada = selecionarRotaMapa(entregas, selecionadaId);

  // Sem rota ativa: ponto registrado mais recente, rotulado como tal.
  const focoSemRota = !selecionada ? entregas.find((e) => pontoDe(e)) : null;
  const foco = selecionada ? pontoDe(selecionada) : focoSemRota ? pontoDe(focoSemRota) : null;
  const origem = selecionada && foco ? `${foco.lat.toFixed(4)},${foco.lng.toFixed(4)}` : null;
  const destino = selecionada ? enderecoDe(selecionada) : null;
  const consulta = !origem && !destino && foco ? `${foco.lat},${foco.lng}` : null;

  return (
    <MapaEntrega
      tamanho="compacto"
      identidade={selecionada?.id ?? focoSemRota?.id ?? null}
      titulo="Mapa da operação"
      consulta={consulta}
      rotuloConsulta="Último ponto registrado"
      origem={origem}
      rotuloOrigem={selecionada?.motoristas?.nome ? `Motorista ${selecionada.motoristas.nome}` : "Motorista"}
      destino={destino}
      cabecalho={
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <IconLocal className="h-4 w-4 text-bronze" /> Mapa da operação
            </h2>
            <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
              <IconRota className="h-3.5 w-3.5" /> {emRota.length} em rota
              {selecionada && (
                <span>
                  {selecionada.gps_atualizado_em
                    ? `· posição ${formatHa(selecionada.gps_atualizado_em, agora)}`
                    : "· aguardando posição"}
                </span>
              )}
            </span>
          </div>
          {selecionada && (
            <p
              className="truncate border-b bg-muted/40 px-4 py-1.5 text-xs tabular-nums text-muted-foreground"
              aria-live="polite"
              title={destino ? `Destino: ${destino}` : undefined}
            >
              Mostrando agora:{" "}
              <span className="font-medium text-foreground">
                {[selecionada.cliente_nome, selecionada.numero_pedido ? `Pedido ${selecionada.numero_pedido}` : null]
                  .filter(Boolean)
                  .join(" · ") || "entrega em rota"}
              </span>
              {emRota.length > 1 ? " · troque em Entregas recentes" : ""}
            </p>
          )}
        </>
      }
    />
  );
}
