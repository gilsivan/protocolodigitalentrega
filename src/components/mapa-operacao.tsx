import { IconLocal, IconRota } from "@/components/icones";
import { MapaEntrega } from "@/components/mapa-entrega";
import { useAgora, formatHa } from "@/lib/gps-ao-vivo";

interface EntregaMapa {
  id: string;
  status: string;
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
}

/**
 * Mapa da operação (admin/loja) — mesma apresentação do mapa do
 * motorista (MapaEntrega). Em rota usa a posição ao vivo
 * (gps_*_atual via Realtime); sem coordenadas, o endereço da primeira
 * entrega em rota; sem rota ativa, estado vazio honesto. Com várias
 * rotas, o rodapé lista cada posição (o embed foca a primeira).
 */
export function MapaOperacao({ entregas }: { entregas: EntregaMapa[] }) {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  const agora = useAgora(emRota.length > 0);
  const ultimaPosicao = emRota
    .map((e) => e.gps_atualizado_em)
    .filter((t): t is string => t != null)
    .sort()
    .at(-1);

  const pontoDe = (e: EntregaMapa) => {
    const lat = e.status === "em_rota" ? e.gps_lat_atual ?? e.lat_inicial : e.lat_entrega ?? e.lat_inicial;
    const lng = e.status === "em_rota" ? e.gps_lng_atual ?? e.lng_inicial : e.lng_entrega ?? e.lng_inicial;
    return lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null;
  };
  const focoEntrega = emRota.find((e) => pontoDe(e)) ?? entregas.find((e) => pontoDe(e));
  const foco = focoEntrega ? pontoDe(focoEntrega) : null;
  const enderecoDe = (e: EntregaMapa) =>
    [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ") || null;
  // Em rota: motorista (origem) + destino do cliente, pinos distintos.
  // Sem rota ativa: ponto registrado mais recente, rotulado como tal.
  const focoEmRota = focoEntrega?.status === "em_rota" ? focoEntrega : null;
  const origem = focoEmRota && foco ? `${foco.lat.toFixed(4)},${foco.lng.toFixed(4)}` : null;
  const destino = focoEmRota ? enderecoDe(focoEmRota) : emRota[0] ? enderecoDe(emRota[0]) : null;
  const consulta = !origem && !destino && foco ? `${foco.lat},${foco.lng}` : null;

  return (
    <MapaEntrega
      titulo="Mapa da operação"
      consulta={consulta}
      rotuloConsulta="Último ponto registrado"
      origem={origem}
      destino={destino}
      cabecalho={
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <IconLocal className="h-4 w-4 text-bronze" /> Mapa da operação
          </h2>
          <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
            <IconRota className="h-3.5 w-3.5" /> {emRota.length} em rota
            {emRota.length > 0 && (
              <span>{ultimaPosicao ? `· posição ${formatHa(ultimaPosicao, agora)}` : "· aguardando posição"}</span>
            )}
          </span>
        </div>
      }
      rodape={
        emRota.length > 1 ? (
          <ul className="divide-y border-t text-xs text-muted-foreground">
            {emRota.map((e, i) => {
              const p = pontoDe(e);
              return (
                <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2">
                  <span className="font-medium text-foreground">Rota {i + 1}</span>
                  <span className="tabular-nums">
                    {p ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : "aguardando posição"}
                  </span>
                  {e.gps_atualizado_em && <span className="tabular-nums">posição {formatHa(e.gps_atualizado_em, agora)}</span>}
                  {e.endereco && <span className="min-w-0 truncate">destino: {e.endereco}</span>}
                </li>
              );
            })}
          </ul>
        ) : undefined
      }
    />
  );
}
