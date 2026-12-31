import { IconLocal, IconRota } from "@/components/icones";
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
 * Mapa da operação (metade da tela no dashboard admin/loja).
 * Em rota usa a posição ao vivo (gps_*_atual, atualizada pelo motorista a
 * cada ~12-30s e recebida via Realtime); entregue usa o ponto de entrega.
 * sem coordenadas, cai para o endereço da primeira entrega em rota;
 * sem rota ativa, mostra estado vazio honesto em vez de mapa decorativo.
 */
export function MapaOperacao({ entregas }: { entregas: EntregaMapa[] }) {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  const agora = useAgora(emRota.length > 0);
  const ultimaPosicao = emRota
    .map((e) => e.gps_atualizado_em)
    .filter((t): t is string => t != null)
    .sort()
    .at(-1);
  const pontos = entregas
    .map((e) => {
      const lat = e.status === "em_rota" ? e.gps_lat_atual ?? e.lat_inicial : e.lat_entrega ?? e.lat_inicial;
      const lng = e.status === "em_rota" ? e.gps_lng_atual ?? e.lng_inicial : e.lng_entrega ?? e.lng_inicial;
      return lat != null && lng != null ? { lat, lng, status: e.status } : null;
    })
    .filter((p): p is { lat: number; lng: number; status: string } => p != null);

  let src: string | null = null;
  if (pontos.length > 0) {
    const lats = pontos.map((p) => p.lat);
    const lngs = pontos.map((p) => p.lng);
    const pad = 0.02;
    const bbox = [
      Math.min(...lngs) - pad,
      Math.min(...lats) - pad,
      Math.max(...lngs) + pad,
      Math.max(...lats) + pad,
    ].join(",");
    const foco = pontos.find((p) => p.status === "em_rota") ?? pontos[0];
    const r4 = (n: number) => Math.round(n * 10_000) / 10_000;
    src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox.split(",").map((v) => r4(Number(v))).join(",")}&layer=mapnik&marker=${r4(foco.lat)},${r4(foco.lng)}`;
  } else if (emRota.length > 0) {
    const e = emRota[0];
    const endereco = [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ");
    if (endereco) src = `https://www.google.com/maps?q=${encodeURIComponent(endereco)}&output=embed`;
  }

  return (
    <section className="flex flex-col painel overflow-hidden" aria-label="Mapa da operação">
      <div className="flex items-center justify-between border-b px-4 py-3">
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
      {src ? (
        <iframe
          title="Mapa da operação"
          src={src}
          className="min-h-56 w-full flex-1 border-0 lg:min-h-72"
          loading="lazy"
        />
      ) : (
        <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-1.5 bg-[radial-gradient(oklch(0.42_0.03_72/7%)_1px,transparent_1.1px)] bg-[size:18px_18px] p-4 text-center text-muted-foreground sm:min-h-48 lg:min-h-72 lg:gap-2 lg:p-6">
          <IconRota className="h-7 w-7 text-bronze/70" />
          <p className="text-sm font-medium text-foreground">Nenhuma rota ativa</p>
          <p className="text-xs">Quando um motorista iniciar uma rota, a posição aparece aqui.</p>
        </div>
      )}
    </section>
  );
}
