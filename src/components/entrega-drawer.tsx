import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Expand } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  ENTREGAS_SELECT_DETALHE,
  ENTREGAS_SELECT_DETALHE_MOTORISTA,
} from "@/lib/entrega-select";
import { frescorGps, idadeEntrega, prazoEntrega } from "@/lib/entregas-operacionais";
import { EstadoErro } from "@/components/estado-erro";
import { LinhaTempoEntrega, type EntregaLinhaTempo } from "@/components/linha-tempo-entrega";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface EntregaResumo extends EntregaLinhaTempo {
  id: string;
  protocolo: string;
  numero_pedido: string | number;
  cliente_nome: string;
  endereco?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  produtos?: string | null;
  gps_lat_atual?: number | null;
  gps_lng_atual?: number | null;
  lojas?: { nome_fantasia: string } | null;
  motoristas?: { nome: string } | null;
}

export function EntregaDrawer({
  entregaId,
  onFechar,
}: {
  entregaId: string | null;
  onFechar: () => void;
}) {
  const { role } = useAuth();
  const consulta = useQuery({
    queryKey: ["entrega-drawer", entregaId, role],
    enabled: Boolean(entregaId),
    refetchInterval: (query) => query.state.data?.status === "em_rota" ? 15_000 : false,
    queryFn: async (): Promise<EntregaResumo | null> => {
      const resultado = role === "motorista"
        ? await supabase
          .from("entregas")
          .select(ENTREGAS_SELECT_DETALHE_MOTORISTA)
          .eq("id", entregaId!)
          .maybeSingle()
        : await supabase
          .from("entregas")
          .select(ENTREGAS_SELECT_DETALHE)
          .eq("id", entregaId!)
          .maybeSingle();
      if (resultado.error) throw resultado.error;
      return resultado.data as EntregaResumo | null;
    },
  });
  const entrega = consulta.data;
  const loja = entrega?.lojas?.nome_fantasia;
  const motorista = entrega?.motoristas?.nome;
  const endereco = entrega
    ? [entrega.endereco, entrega.cidade, entrega.estado, entrega.cep].filter(Boolean).join(", ")
    : "";
  const prazo = entrega ? prazoEntrega(entrega) : null;
  const gps = entrega ? frescorGps(entrega) : null;
  const mapaUrl = entrega?.gps_lat_atual != null && entrega.gps_lng_atual != null
    ? `https://www.google.com/maps?q=${entrega.gps_lat_atual},${entrega.gps_lng_atual}`
    : endereco
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`
      : null;

  return (
    <Sheet open={Boolean(entregaId)} onOpenChange={(aberto) => { if (!aberto) onFechar(); }}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto bg-background p-0 sm:max-w-xl"
        aria-label="Resumo da entrega"
      >
        <SheetHeader className="sticky top-0 z-10 border-b bg-background/95 px-5 py-4 pr-12 text-left backdrop-blur">
          <p className="micro-label">Resumo operacional</p>
          <SheetTitle className="font-serif text-2xl font-medium leading-tight">
            {entrega ? `Pedido ${entrega.numero_pedido}` : "Entrega"}
          </SheetTitle>
          <SheetDescription className="texto-copiavel font-mono text-xs">
            {entrega?.protocolo ?? "Carregando registro..."}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-5 py-5">
          {consulta.isLoading && (
            <div className="space-y-3" aria-busy="true">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          )}

          {consulta.isError && !entrega && (
            <EstadoErro
              titulo="Não foi possível carregar o resumo"
              descricao="A entrega não foi considerada apagada ou cancelada. A consulta do painel falhou."
              onTentarNovamente={() => void consulta.refetch()}
              tentando={consulta.isFetching}
            />
          )}

          {!consulta.isLoading && !consulta.isError && !entrega && (
            <p className="text-sm text-muted-foreground">Entrega não encontrada no seu alcance.</p>
          )}

          {entrega && (
            <>
              <section className="painel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="texto-copiavel truncate text-base font-semibold">{entrega.cliente_nome}</h3>
                    <p className="texto-copiavel mt-1 text-sm leading-relaxed text-muted-foreground">{endereco || "Endereço não informado"}</p>
                  </div>
                  <StatusBadge status={entrega.status} />
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
                  <div>
                    <dt className="micro-label">Loja</dt>
                    <dd className="mt-1 break-words">{loja ?? "Não informada"}</dd>
                  </div>
                  <div>
                    <dt className="micro-label">Motorista</dt>
                    <dd className="mt-1 break-words">{motorista ?? "Sem motorista"}</dd>
                  </div>
                  <div>
                    <dt className="micro-label">Idade</dt>
                    <dd className="mt-1 tabular-nums">{idadeEntrega(entrega.created_at)}</dd>
                  </div>
                  <div>
                    <dt className="micro-label">Prazo</dt>
                    <dd className={`mt-1 tabular-nums ${prazo?.atrasada ? "font-semibold text-destructive" : ""}`}>
                      {prazo?.rotulo}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="micro-label">Posição</dt>
                    <dd className={`mt-1 ${gps?.estado === "antigo" || gps?.estado === "sem-sinal" ? "font-semibold text-destructive" : ""}`}>
                      {entrega.status === "em_rota" ? gps?.rotulo : "Motorista fora de rota"}
                      {endereco ? ` · destino em ${endereco}` : ""}
                    </dd>
                  </div>
                </dl>
                {entrega.produtos && (
                  <div className="mt-4 border-t pt-4">
                    <p className="micro-label">Produtos</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm">{entrega.produtos}</p>
                  </div>
                )}
              </section>

              <section className="painel p-4">
                <h3 className="mb-4 text-sm font-semibold">Linha do tempo</h3>
                <LinhaTempoEntrega entrega={entrega} motoristaNome={motorista} compacta />
              </section>

              <div className="grid gap-2 sm:grid-cols-2">
                {mapaUrl && (
                  <a
                    href={mapaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted/60"
                  >
                    Abrir no mapa <ExternalLink className="h-4 w-4" />
                  </a>
                )}
                <Link
                  to="/app/entregas/$id"
                  params={{ id: entrega.id }}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
                >
                  <Expand className="h-4 w-4" /> Página completa
                </Link>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
