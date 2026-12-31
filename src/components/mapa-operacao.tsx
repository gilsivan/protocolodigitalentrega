import { useState } from "react";
import { IconLocal, IconRota } from "@/components/icones";
import { MapaEntrega } from "@/components/mapa-entrega";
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
  lojas?: { nome_fantasia: string | null } | null;
  motoristas?: { nome: string | null } | null;
}

const POSICAO_ANTIGA_MS = 5 * 60 * 1000;

/**
 * Mapa da operação (admin/loja): mesma apresentação do mapa do
 * motorista (MapaEntrega). O alcance vem da RLS da consulta: a loja
 * recebe só as entregas dela, o admin recebe as de todas as lojas.
 *
 * Com mais de uma entrega em rota, um seletor acima do mapa troca a
 * rota exibida (o embed do Google desenha uma rota por vez: A é o
 * motorista selecionado, B é o destino dele). A seleção fica estável
 * nas atualizações em tempo real; se a entrega selecionada sair de
 * rota, o mapa passa para a próxima.
 */
export function MapaOperacao({
  entregas,
  mostrarLoja = false,
}: {
  entregas: EntregaMapa[];
  /** Admin vê rotas de várias lojas: o seletor identifica a loja. */
  mostrarLoja?: boolean;
}) {
  const emRota = entregas.filter((e) => e.status === "em_rota");
  const agora = useAgora(emRota.length > 0);
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);

  const pontoDe = (e: EntregaMapa) => {
    const lat = e.status === "em_rota" ? e.gps_lat_atual ?? e.lat_inicial : e.lat_entrega ?? e.lat_inicial;
    const lng = e.status === "em_rota" ? e.gps_lng_atual ?? e.lng_inicial : e.lng_entrega ?? e.lng_inicial;
    return lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null;
  };
  const enderecoDe = (e: EntregaMapa) =>
    [e.endereco, e.cidade, e.estado].filter(Boolean).join(", ") || null;
  const posicaoAntiga = (e: EntregaMapa) =>
    e.gps_atualizado_em != null && agora - new Date(e.gps_atualizado_em).getTime() > POSICAO_ANTIGA_MS;
  const rotuloDe = (e: EntregaMapa, i: number) =>
    e.motoristas?.nome || `Rota ${i + 1}`;

  // Seleção estável: mantém a entrega escolhida enquanto ela estiver
  // em rota; saiu de rota, cai para a primeira da lista.
  const selecionada = emRota.find((e) => e.id === selecionadaId) ?? emRota[0] ?? null;

  // Sem rota ativa: ponto registrado mais recente, rotulado como tal.
  const focoSemRota = !selecionada ? entregas.find((e) => pontoDe(e)) : null;
  const foco = selecionada ? pontoDe(selecionada) : focoSemRota ? pontoDe(focoSemRota) : null;
  const origem = selecionada && foco ? `${foco.lat.toFixed(4)},${foco.lng.toFixed(4)}` : null;
  const destino = selecionada ? enderecoDe(selecionada) : null;
  const consulta = !origem && !destino && foco ? `${foco.lat},${foco.lng}` : null;

  const seletor =
    emRota.length > 0 ? (
      <div
        className="flex flex-wrap gap-2 border-b px-4 py-3"
        role="group"
        aria-label="Escolher rota exibida no mapa"
      >
        {emRota.map((e, i) => {
          const ativa = selecionada?.id === e.id;
          const antiga = posicaoAntiga(e);
          return (
            <button
              key={e.id}
              type="button"
              aria-pressed={ativa}
              onClick={() => setSelecionadaId(e.id)}
              className={`min-h-11 min-w-40 flex-1 basis-40 rounded-[11px] border px-3 py-2 text-left transition-colors sm:max-w-64 ${
                ativa
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted/50"
              }`}
            >
              <span className="flex items-center gap-1.5 text-[13px] font-medium leading-tight">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${antiga ? "bg-warning" : "bg-success"}`}
                />
                <span className="truncate">
                  {[e.cliente_nome, e.numero_pedido ? `Pedido ${e.numero_pedido}` : null]
                    .filter(Boolean)
                    .join(" · ") || rotuloDe(e, i)}
                </span>
              </span>
              <span
                className={`mt-0.5 block truncate text-[11px] leading-tight tabular-nums ${
                  ativa ? "text-primary-foreground/80" : "text-muted-foreground"
                }`}
              >
                {[rotuloDe(e, i), mostrarLoja ? e.lojas?.nome_fantasia : null, e.endereco]
                  .filter(Boolean)
                  .join(" · ") || "Entrega em rota"}
              </span>
              <span
                className={`mt-0.5 block text-[11px] leading-tight tabular-nums ${
                  antiga
                    ? ativa
                      ? "font-medium text-warning"
                      : "font-medium text-warning"
                    : ativa
                      ? "text-primary-foreground/80"
                      : "text-muted-foreground"
                }`}
              >
                {e.gps_atualizado_em
                  ? `posição ${formatHa(e.gps_atualizado_em, agora)}${antiga ? ", posição antiga" : ""}`
                  : "aguardando posição"}
              </span>
            </button>
          );
        })}
      </div>
    ) : null;

  return (
    <MapaEntrega
      identidade={selecionada?.id ?? focoSemRota?.id ?? null}
      titulo="Mapa da operação"
      consulta={consulta}
      rotuloConsulta="Último ponto registrado"
      origem={origem}
      rotuloOrigem={selecionada?.motoristas?.nome ? `Motorista ${selecionada.motoristas.nome}` : "Motorista"}
      destino={destino}
      cabecalho={
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-3">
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
          {seletor}
          {emRota.length > 1 && selecionada && (
            <p className="border-b bg-muted/40 px-4 py-2 text-xs tabular-nums text-muted-foreground" aria-live="polite">
              Mostrando agora:{" "}
              <span className="font-medium text-foreground">
                {[selecionada.cliente_nome, selecionada.numero_pedido ? `Pedido ${selecionada.numero_pedido}` : null]
                  .filter(Boolean)
                  .join(" · ") || "entrega em rota"}
              </span>
              {destino ? ` · destino ${destino}` : ""}
            </p>
          )}
        </>
      }
      rodape={
        emRota.length > 1 ? (
          <ul className="divide-y border-t text-xs text-muted-foreground">
            {emRota.map((e, i) => {
              const p = pontoDe(e);
              const ativa = selecionada?.id === e.id;
              const antiga = posicaoAntiga(e);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    aria-pressed={ativa}
                    onClick={() => setSelecionadaId(e.id)}
                    className={`flex min-h-11 w-full flex-wrap items-baseline gap-x-3 px-4 py-2 text-left transition-colors hover:bg-muted/40 ${
                      ativa ? "bg-muted/50" : ""
                    }`}
                  >
                    <span className="font-medium text-foreground">
                      {rotuloDe(e, i)}
                      {ativa ? " · no mapa" : ""}
                    </span>
                    {mostrarLoja && e.lojas?.nome_fantasia && <span>{e.lojas.nome_fantasia}</span>}
                    {(e.cliente_nome || e.numero_pedido) && (
                      <span className="tabular-nums">
                        {[e.cliente_nome, e.numero_pedido ? `Pedido ${e.numero_pedido}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                    <span className="tabular-nums">
                      {p ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : "aguardando posição"}
                    </span>
                    {e.gps_atualizado_em && (
                      <span className={`tabular-nums ${antiga ? "font-medium text-warning" : ""}`}>
                        posição {formatHa(e.gps_atualizado_em, agora)}
                        {antiga ? ", posição antiga" : ""}
                      </span>
                    )}
                    {e.endereco && <span className="min-w-0 truncate">destino: {e.endereco}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : undefined
      }
    />
  );
}
