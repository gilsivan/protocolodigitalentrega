import { useState } from "react";
import { Search, X } from "lucide-react";
import { IconLocal, IconRota } from "@/components/icones";
import { filtrarRotas } from "@/lib/mapa-seletor";
import { MapaEntrega } from "@/components/mapa-entrega";
import { useAgora, formatHa } from "@/lib/gps-ao-vivo";

interface EntregaMapa {
  id: string;
  status: string;
  cliente_nome?: string | null;
  numero_pedido?: string | number | null;
  protocolo?: string | null;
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
 * Com mais de uma entrega em rota, um seletor compacto acima do
 * mapa troca a rota exibida (o embed do Google desenha uma rota por
 * vez: A é o motorista selecionado, B é o destino dele). A busca
 * filtra por motorista, loja, cliente, pedido, protocolo ou
 * destino e a lista mostra poucas linhas por vez, com rolagem, para
 * funcionar com muitas rotas sem empurrar o mapa. A seleção fica
 * estável nas atualizações em tempo real e não muda ao filtrar; se
 * a entrega selecionada sair de rota, o mapa passa para a próxima.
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
  const [busca, setBusca] = useState("");
  const filtradas = filtrarRotas(emRota, busca);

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
      <div className="border-b px-4 py-3" role="group" aria-label="Escolher rota exibida no mapa">
        {emRota.length > 1 && (
          <div className="mb-2 flex items-center gap-3">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={busca}
                onChange={(ev) => setBusca(ev.target.value)}
                placeholder="Buscar motorista, loja, cliente, pedido..."
                aria-label="Buscar rota em andamento"
                className="h-11 w-full min-w-0 rounded-[11px] border border-border bg-card pl-9 pr-9 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"
              />
              {busca && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setBusca("")}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted/60"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {busca.trim()
                ? `${filtradas.length} de ${emRota.length} em rota`
                : `${emRota.length} em rota`}
            </span>
          </div>
        )}
        {filtradas.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">
            Nenhuma rota encontrada para essa busca.{" "}
            <button
              type="button"
              onClick={() => setBusca("")}
              className="font-medium text-foreground underline underline-offset-2"
            >
              Limpar busca
            </button>
          </p>
        ) : (
          <ul className="max-h-60 divide-y overflow-y-auto rounded-[11px] border border-border">
            {filtradas.map((e) => {
              const i = emRota.indexOf(e);
              const ativa = selecionada?.id === e.id;
              const antiga = posicaoAntiga(e);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    aria-pressed={ativa}
                    onClick={() => setSelecionadaId(e.id)}
                    className={`flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                      ativa ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted/50"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${antiga ? "bg-warning" : "bg-success"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium leading-tight">
                        {[e.cliente_nome, e.numero_pedido ? `Pedido ${e.numero_pedido}` : null]
                          .filter(Boolean)
                          .join(" · ") || rotuloDe(e, i)}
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
                    </span>
                    <span
                      className={`shrink-0 text-[11px] leading-tight tabular-nums ${
                        antiga
                          ? "font-medium text-warning"
                          : ativa
                            ? "text-primary-foreground/80"
                            : "text-muted-foreground"
                      }`}
                    >
                      {e.gps_atualizado_em
                        ? `posição ${formatHa(e.gps_atualizado_em, agora)}${antiga ? ", antiga" : ""}`
                        : "aguardando posição"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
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
    />
  );
}
