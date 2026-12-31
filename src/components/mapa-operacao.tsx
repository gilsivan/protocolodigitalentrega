import { MapPin, Truck } from "lucide-react";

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
}

/**
 * Mapa da operação (metade da tela no dashboard admin/loja).
 * Usa coordenadas GPS já capturadas (início de rota/entrega) no OpenStreetMap;
 * sem coordenadas, cai para o endereço da primeira entrega em rota;
 * sem rota ativa, mostra estado vazio honesto em vez de mapa decorativo.
 */
export function MapaOperacao({ entregas }: { entregas: EntregaMapa[] }) {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  const pontos = entregas
    .map((e) => {
      const lat = e.lat_entrega ?? e.lat_inicial;
      const lng = e.lng_entrega ?? e.lng_inicial;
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
    src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${foco.lat},${foco.lng}`;
  } else if (emRota.length > 0) {
    const e = emRota[0];
    const endereco = [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ");
    if (endereco) src = `https://www.google.com/maps?q=${encodeURIComponent(endereco)}&output=embed`;
  }

  return (
    <div className="bg-card border rounded-xl overflow-hidden shadow-sm flex flex-col">
      <div className="p-4 border-b flex items-center justify-between">
        <h2 className="font-semibold flex items-center gap-2">
          <MapPin className="w-4 h-4 text-primary" /> Mapa da operação
        </h2>
        <span className="text-xs text-muted-foreground flex items-center gap-1">
          <Truck className="w-3.5 h-3.5" /> {emRota.length} em rota
        </span>
      </div>
      {src ? (
        <iframe
          title="Mapa da operação"
          src={src}
          className="w-full flex-1 min-h-72 border-0"
          loading="lazy"
        />
      ) : (
        <div className="flex-1 min-h-72 flex flex-col items-center justify-center gap-2 bg-muted/40 text-muted-foreground p-6 text-center">
          <MapPin className="w-8 h-8" />
          <p className="text-sm font-medium">Nenhuma rota ativa no momento</p>
          <p className="text-xs">Quando um motorista iniciar uma rota, a posição aparece aqui.</p>
        </div>
      )}
    </div>
  );
}
