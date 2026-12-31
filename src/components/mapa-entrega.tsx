import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconLocal, IconRota } from "@/components/icones";
import "leaflet/dist/leaflet.css";

/**
 * Mapa único do PDE — mesma apresentação em todas as superfícies
 * (motorista, admin, loja e cliente), com pinos desenhados e bem
 * diferentes entre si (o embed do Google só dá pinos A/B idênticos):
 *
 * - Motorista: círculo bronze pulsante com volante branco.
 * - Destino (endereço do cliente): pino grafite em gota com bandeira.
 * - Ponto registrado (evidência): ponto grafite cheio.
 *
 * Leaflet + tiles claros CARTO/OSM (identidade pedra), linha tracejada
 * bronze ligando motorista → destino (trajeto direto, não é rota de
 * rua). O endereço do destino é geocodificado no Nominatim (cache em
 * memória/localStorage); se geocode ou Leaflet falharem, cai para o
 * embed de direções do Google — nunca mapa em branco.
 */

type LatLng = { lat: number; lng: number };

const cacheGeocode = new Map<string, LatLng | null>();

async function geocodificar(endereco: string): Promise<LatLng | null> {
  const chave = endereco.trim().toLowerCase();
  if (cacheGeocode.has(chave)) return cacheGeocode.get(chave) ?? null;
  try {
    const salvo = localStorage.getItem(`pde-geo:${chave}`);
    if (salvo) {
      const p = JSON.parse(salvo) as LatLng;
      cacheGeocode.set(chave, p);
      return p;
    }
  } catch { /* sem storage, segue */ }
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(endereco)}`,
      { headers: { Accept: "application/json" } },
    );
    const dados = (await r.json()) as Array<{ lat: string; lon: string }>;
    const p = dados[0] ? { lat: Number(dados[0].lat), lng: Number(dados[0].lon) } : null;
    cacheGeocode.set(chave, p);
    if (p) { try { localStorage.setItem(`pde-geo:${chave}`, JSON.stringify(p)); } catch { /* ok */ } }
    return p;
  } catch {
    return null;
  }
}

function parseCoords(s: string | null | undefined): LatLng | null {
  if (!s) return null;
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

const VOLANTE = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 14.6V20M3.8 10.2l5.7 1.3M20.2 10.2l-5.7 1.3"/></svg>`;
const BANDEIRA = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 4.5c3-1.6 6 1.4 9 0v6c-3 1.4-6-1.6-9 0"/></svg>`;

function htmlMotorista() {
  return `<div style="position:relative;width:40px;height:40px">
    <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(166,124,62,.35);animation:pde-pulso 1.8s ease-out infinite"></span>
    <span style="position:absolute;inset:3px;border-radius:9999px;background:#a67c3e;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(40,32,20,.45);display:flex;align-items:center;justify-content:center">${VOLANTE}</span>
  </div><style>@keyframes pde-pulso{0%{transform:scale(.62);opacity:.9}100%{transform:scale(1.25);opacity:0}}</style>`;
}
function htmlDestino() {
  return `<div style="position:relative;width:34px;height:44px;filter:drop-shadow(0 2px 5px rgba(40,32,20,.45))">
    <span style="position:absolute;left:2px;top:0;width:30px;height:30px;background:#33302b;border:2.5px solid #fff;border-radius:50% 50% 50% 4px;transform:rotate(-45deg)"></span>
    <span style="position:absolute;left:0;top:4px;width:34px;display:flex;justify-content:center">${BANDEIRA}</span>
  </div>`;
}
function htmlRegistro() {
  return `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#33302b;border:3px solid #fff;box-shadow:0 1px 6px rgba(40,32,20,.5)"></span>`;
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
  /** Posição do motorista, "lat,lng" — círculo bronze pulsante. */
  origem?: string | null;
  rotuloOrigem?: string;
  /** Endereço do cliente — pino grafite com bandeira. */
  destino?: string | null;
  rotuloDestino?: string;
  cabecalho?: ReactNode;
  rodape?: ReactNode;
  vazioTitulo?: string;
  vazioTexto?: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapaRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const marcadoresRef = useRef<{ motorista?: any; destino?: any; linha?: any }>({});
  const enquadrouRef = useRef<string>("");
  const [falhou, setFalhou] = useState(false);
  const [destinoCoords, setDestinoCoords] = useState<LatLng | null>(null);
  const [consultaCoords, setConsultaCoords] = useState<LatLng | null>(null);

  const origemCoords = parseCoords(origem);
  const consultaEhCoords = parseCoords(consulta);
  const temPonto = Boolean(origem || destino || consulta);

  // Geocodifica endereço do destino (e consulta em texto, se for o caso).
  useEffect(() => {
    let vivo = true;
    if (destino) void geocodificar(destino).then((p) => { if (vivo) { setDestinoCoords(p); if (!p) setFalhou(true); } });
    else setDestinoCoords(null);
    return () => { vivo = false; };
  }, [destino]);
  useEffect(() => {
    let vivo = true;
    if (consulta && !consultaEhCoords && !origem && !destino)
      void geocodificar(consulta).then((p) => { if (vivo) { setConsultaCoords(p); if (!p) setFalhou(true); } });
    else setConsultaCoords(null);
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta, origem, destino]);

  const pontoUnico: { coords: LatLng; tipo: "motorista" | "destino" | "registro" } | null =
    !origem && !destino
      ? consultaEhCoords
        ? { coords: consultaEhCoords, tipo: tipoConsulta }
        : consultaCoords
          ? { coords: consultaCoords, tipo: tipoConsulta }
          : null
      : null;

  const chaveEnquadramento = destino ?? consulta ?? "";

  useEffect(() => {
    if (!temPonto || falhou || !containerRef.current) return;
    const pontos: Array<{ coords: LatLng; tipo: "motorista" | "destino" | "registro" }> = [];
    if (origemCoords) pontos.push({ coords: origemCoords, tipo: "motorista" });
    if (destinoCoords) pontos.push({ coords: destinoCoords, tipo: "destino" });
    if (pontoUnico) pontos.push(pontoUnico);
    if (pontos.length === 0) return; // aguardando geocode

    let cancelado = false;
    void (async () => {
      try {
        const L = (await import("leaflet")).default;
        if (cancelado || !containerRef.current) return;
        if (!mapaRef.current) {
          mapaRef.current = L.map(containerRef.current, { scrollWheelZoom: false, attributionControl: true });
          L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
            maxZoom: 19,
          }).addTo(mapaRef.current);
        }
        const mapa = mapaRef.current;
        const icone = (tipo: string) =>
          L.divIcon({
            className: "",
            html: tipo === "motorista" ? htmlMotorista() : tipo === "destino" ? htmlDestino() : htmlRegistro(),
            iconSize: tipo === "motorista" ? [40, 40] : tipo === "destino" ? [34, 44] : [18, 18],
            iconAnchor: tipo === "motorista" ? [20, 20] : tipo === "destino" ? [17, 42] : [9, 9],
          });
        const m = marcadoresRef.current;
        const porTipo = (tipo: string) => pontos.find((p) => p.tipo === tipo)?.coords;
        const mot = porTipo("motorista");
        const des = porTipo("destino");
        const uni = pontos.length === 1 && !mot && !des ? pontos[0] : null;

        if (mot) {
          if (m.motorista) m.motorista.setLatLng([mot.lat, mot.lng]);
          else m.motorista = L.marker([mot.lat, mot.lng], { icon: icone("motorista"), zIndexOffset: 1000 }).addTo(mapa);
        } else if (m.motorista) { m.motorista.remove(); m.motorista = undefined; }

        const alvoDestino = des ?? (uni?.tipo === "destino" ? uni.coords : null);
        if (alvoDestino) {
          if (m.destino) m.destino.setLatLng([alvoDestino.lat, alvoDestino.lng]);
          else m.destino = L.marker([alvoDestino.lat, alvoDestino.lng], { icon: icone("destino") }).addTo(mapa);
        } else if (uni) {
          if (m.destino) { m.destino.setLatLng([uni.coords.lat, uni.coords.lng]); m.destino.setIcon(icone(uni.tipo)); }
          else m.destino = L.marker([uni.coords.lat, uni.coords.lng], { icon: icone(uni.tipo) }).addTo(mapa);
        } else if (m.destino) { m.destino.remove(); m.destino = undefined; }

        if (mot && des) {
          const trajeto: [number, number][] = [[mot.lat, mot.lng], [des.lat, des.lng]];
          if (m.linha) m.linha.setLatLngs(trajeto);
          else m.linha = L.polyline(trajeto, { color: "#a67c3e", weight: 3, dashArray: "2 7", lineCap: "round", opacity: 0.9 }).addTo(mapa);
        } else if (m.linha) { m.linha.remove(); m.linha = undefined; }

        // Enquadra na primeira vez e quando o destino muda; nos ticks
        // de GPS só acompanha se o motorista sair da área visível.
        if (enquadrouRef.current !== chaveEnquadramento || !mapa._loaded) {
          enquadrouRef.current = chaveEnquadramento;
          if (pontos.length > 1)
            mapa.fitBounds(L.latLngBounds(pontos.map((p) => [p.coords.lat, p.coords.lng] as [number, number])), { padding: [44, 44], maxZoom: 16 });
          else mapa.setView([pontos[0].coords.lat, pontos[0].coords.lng], 15);
        } else if (mot && !mapa.getBounds().pad(-0.15).contains([mot.lat, mot.lng])) {
          mapa.panTo([mot.lat, mot.lng]);
        }
        setTimeout(() => mapa.invalidateSize(), 60);
      } catch {
        if (!cancelado) setFalhou(true);
      }
    })();
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origem, destinoCoords, consultaCoords, consulta, falhou]);

  useEffect(() => () => { mapaRef.current?.remove(); mapaRef.current = null; }, []);

  const srcGoogle =
    origem && destino
      ? `https://www.google.com/maps?saddr=${encodeURIComponent(origem)}&daddr=${encodeURIComponent(destino)}&output=embed`
      : destino
        ? `https://www.google.com/maps?q=${encodeURIComponent(destino)}&output=embed`
        : origem
          ? `https://www.google.com/maps?q=${encodeURIComponent(origem)}&output=embed`
          : consulta
            ? `https://www.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`
            : null;

  const miniMotorista = (
    <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-white bg-[#a67c3e] shadow">
      <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.6" /><path d="M12 14.6V20M3.8 10.2l5.7 1.3M20.2 10.2l-5.7 1.3" /></svg>
    </span>
  );
  const miniDestino = (
    <span aria-hidden="true" className="relative flex h-5 w-5 shrink-0 items-start justify-center">
      <span className="absolute left-1/2 top-0 h-4 w-4 -translate-x-1/2 rotate-[-45deg] rounded-full rounded-bl-[3px] border-2 border-white bg-[#33302b] shadow" />
      <svg viewBox="0 0 24 24" className="relative mt-[3px] h-2.5 w-2.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 21V4" /><path d="M6 4.5c3-1.6 6 1.4 9 0v6c-3 1.4-6-1.6-9 0" /></svg>
    </span>
  );

  const legenda =
    origem && destino ? (
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          {miniMotorista}
          <span className="truncate"><span className="font-medium text-foreground">{rotuloOrigem}</span> — posição ao vivo</span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          {miniDestino}
          <span className="truncate"><span className="font-medium text-foreground">{rotuloDestino}</span>: {destino}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="w-6 border-t-[3px] border-dotted border-[#a67c3e]" />
          trajeto direto
        </span>
      </div>
    ) : destino ? (
      <p className="flex min-w-0 items-center gap-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
        {miniDestino}
        <span className="truncate"><span className="font-medium text-foreground">{rotuloDestino}</span>: {destino}</span>
      </p>
    ) : origem || rotuloConsulta ? (
      <p className="flex min-w-0 items-center gap-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
        {origem || tipoConsulta === "motorista" ? miniMotorista : tipoConsulta === "destino" ? miniDestino : <IconLocal className="h-3.5 w-3.5 shrink-0 text-foreground" />}
        <span className="truncate">
          <span className="font-medium text-foreground">{origem ? rotuloOrigem : rotuloConsulta}</span>
          {origem ? " — posição ao vivo" : ""}
        </span>
      </p>
    ) : null;

  return (
    <section className={`painel flex min-w-0 max-w-full flex-col overflow-hidden ${className}`} aria-label={titulo}>
      {cabecalho}
      {!temPonto ? (
        <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-1.5 bg-[radial-gradient(oklch(0.42_0.03_72/7%)_1px,transparent_1.1px)] bg-[size:18px_18px] p-4 text-center text-muted-foreground sm:min-h-48 lg:min-h-64 lg:gap-2 lg:p-6">
          <IconRota className="h-7 w-7 text-bronze/70" />
          <p className="text-sm font-medium text-foreground">{vazioTitulo}</p>
          <p className="text-xs">{vazioTexto}</p>
        </div>
      ) : falhou && srcGoogle ? (
        <iframe title={titulo} src={srcGoogle} className="h-64 w-full min-w-0 max-w-full flex-1 border-0" loading="lazy" />
      ) : (
        <div ref={containerRef} role="img" aria-label={titulo} className="z-0 h-64 w-full min-w-0 max-w-full flex-1 bg-[#ece7dd]" />
      )}
      {temPonto && legenda}
      {rodape}
    </section>
  );
}
