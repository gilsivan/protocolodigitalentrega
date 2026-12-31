import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Rastreio GPS em tempo real da entrega em rota.
 *
 * Enquanto a tela do motorista estiver aberta e a entrega em rota,
 * watchPosition grava a última posição em entregas.gps_*_atual (o que a
 * Operação, o Mapa e o link público do cliente leem) e o ponto no
 * histórico public.localizacoes.
 *
 * Throttle: no máximo 1 gravação a cada 12s, e só se deslocou >= 25m ou
 * se passaram >= 30s desde a última gravação (heartbeat, para o
 * "atualizado há Xs" de quem acompanha não envelhecer com o motorista
 * parado). A primeira posição grava na hora.
 *
 * Limitação honesta: navegador não rastreia em segundo plano de forma
 * confiável: se o motorista fechar a tela/app, a posição congela na
 * última gravada e quem acompanha vê isso pelo "atualizado há Xs".
 */

export type GpsStatus = "aguardando" | "ao-vivo" | "negado" | "sem-sinal" | "timeout" | "indisponivel";

export interface GpsAoVivo {
  status: GpsStatus;
  /** Quando a última posição foi gravada no banco. */
  atualizadoEm: Date | null;
  lat: number | null;
  lng: number | null;
  /** Desde quando estamos sem fix nesta tentativa (para instruir na tela). */
  aguardandoDesde: number | null;
  /** Redispara getCurrentPosition + watchPosition (botão "Tentar novamente"). */
  tentarNovamente: () => void;
}

const INTERVALO_MIN_MS = 12_000;
const HEARTBEAT_MS = 30_000;
const DESLOCAMENTO_MIN_M = 25;

function distanciaM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function useGpsAoVivo(entregaId: string, ativo: boolean): GpsAoVivo {
  const [estado, setEstado] = useState<Omit<GpsAoVivo, "tentarNovamente">>({
    status: "aguardando",
    atualizadoEm: null,
    lat: null,
    lng: null,
    aguardandoDesde: null,
  });
  const [tentativa, setTentativa] = useState(0);
  const ultimoEnvio = useRef<{ lat: number; lng: number; em: number } | null>(null);
  const gravando = useRef(false);

  useEffect(() => {
    if (!ativo) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setEstado((e) => ({ ...e, status: "indisponivel" }));
      return;
    }
    let cancelado = false;
    ultimoEnvio.current = null;
    setEstado((e) =>
      e.atualizadoEm ? e : { ...e, status: "aguardando", aguardandoDesde: Date.now() },
    );

    async function gravar(lat: number, lng: number) {
      if (gravando.current) return;
      gravando.current = true;
      const agora = new Date();
      // Posição atual (lida por Operação/Mapa/link do cliente).
      // Numa rota com varias entregas, todas as entregas em rota do
      // mesmo motorista recebem a mesma posicao: cada cliente acompanha
      // a sua, sem ver dados das outras.
      const { data: atual } = await supabase
        .from("entregas").select("motorista_id").eq("id", entregaId).maybeSingle();
      let q = supabase.from("entregas").update({
        gps_lat_atual: lat,
        gps_lng_atual: lng,
        gps_atualizado_em: agora.toISOString(),
      });
      q = atual?.motorista_id
        ? q.eq("motorista_id", atual.motorista_id).eq("status", "em_rota")
        : q.eq("id", entregaId);
      const { error } = await q;
      gravando.current = false;
      if (cancelado) return;
      if (error) {
        // Falha ao gravar (rede/banco): tenta de novo em 5s com a mesma
        // coordenada: se o aparelho estiver parado, o watchPosition pode
        // não disparar outra vez e a primeira posição nunca gravaria.
        setTimeout(() => { if (!cancelado) void gravar(lat, lng); }, 5_000);
        return;
      }
      // Histórico de pontos da rota (falha aqui não afeta o ao vivo).
      void supabase.from("localizacoes").insert({ entrega_id: entregaId, lat, lng });
      ultimoEnvio.current = { lat, lng, em: agora.getTime() };
      setEstado({ status: "ao-vivo", atualizadoEm: agora, lat, lng, aguardandoDesde: null });
    }

    function aoReceberPosicao(pos: GeolocationPosition) {
        const { latitude: lat, longitude: lng } = pos.coords;
        const ultimo = ultimoEnvio.current;
        const agora = Date.now();
        if (!ultimo) {
          void gravar(lat, lng);
          return;
        }
        const desdeUltimo = agora - ultimo.em;
        if (desdeUltimo < INTERVALO_MIN_MS) return;
        if (
          desdeUltimo >= HEARTBEAT_MS ||
          distanciaM(ultimo.lat, ultimo.lng, lat, lng) >= DESLOCAMENTO_MIN_M
        ) {
          void gravar(lat, lng);
        }
    }

    function aoErrar(err: GeolocationPositionError) {
      if (cancelado) return;
      // 1 = permissão negada; 2 = posição indisponível; 3 = timeout.
      // Sem fix ainda, cada um vira estado próprio com instrução na tela;
      // já ao vivo, mantém o ao vivo (a última posição segue valendo).
      setEstado((e) => ({
        ...e,
        status:
          err.code === 1 ? "negado"
          : e.atualizadoEm ? "ao-vivo"
          : err.code === 3 ? "timeout"
          : "sem-sinal",
        aguardandoDesde: e.atualizadoEm ? null : e.aguardandoDesde ?? Date.now(),
      }));
    }

    // Fix imediato sem esperar o watch: alta precisão primeiro; se der
    // timeout/sem sinal, aceita posição de rede (baixa precisão) para o
    // cliente ver o motorista quanto antes.
    function buscarAgora() {
      navigator.geolocation.getCurrentPosition(
        aoReceberPosicao,
        (err) => {
          if (err.code === 1) { aoErrar(err); return; }
          navigator.geolocation.getCurrentPosition(
            aoReceberPosicao,
            aoErrar,
            { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
          );
        },
        { enableHighAccuracy: true, maximumAge: 5_000, timeout: 10_000 },
      );
    }
    buscarAgora();
    // Enquanto não houver primeira gravação, tenta de novo a cada 15s:
    // cobre permissão concedida depois, sinal que volta, prompt respondido.
    const retry = setInterval(() => {
      if (!ultimoEnvio.current) buscarAgora();
    }, 15_000);

    const watchId = navigator.geolocation.watchPosition(
      aoReceberPosicao,
      aoErrar,
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );

    return () => {
      cancelado = true;
      clearInterval(retry);
      navigator.geolocation.clearWatch(watchId);
    };
  }, [entregaId, ativo, tentativa]);

  return { ...estado, tentarNovamente: () => setTentativa((t) => t + 1) };
}

/** Relógio de 1s para textos "atualizado há Xs" sem recarregar dados. */
export function useAgora(ativo: boolean): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => setAgora(Date.now()), 1_000);
    return () => clearInterval(t);
  }, [ativo]);
  return agora;
}

/** "agora", "há 8s", "há 2min", "há 1h 5min" a partir de um timestamp. */
export function formatHa(quando: string | Date | null | undefined, agora: number): string | null {
  if (!quando) return null;
  const t = quando instanceof Date ? quando.getTime() : new Date(quando).getTime();
  if (Number.isNaN(t)) return null;
  const s = Math.max(0, Math.floor((agora - t) / 1_000));
  if (s < 3) return "agora";
  if (s < 60) return `há ${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `há ${m}min`;
  const h = Math.floor(m / 60);
  return `há ${h}h ${m % 60}min`;
}
