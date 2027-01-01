import { frescorGps, idadeEntrega, prazoEntrega } from "@/lib/entregas-operacionais";

export interface EntregaLinhaTempo {
  status: string;
  created_at: string;
  updated_at?: string | null;
  motorista_id?: string | null;
  data_prevista?: string | null;
  data_inicio_rota?: string | null;
  rota_inicio_at?: string | null;
  gps_atualizado_em?: string | null;
  entregue_at?: string | null;
  confirmado_at?: string | null;
  contestado_at?: string | null;
  contestacao_motivo?: string | null;
  assinatura_url?: string | null;
  foto_recebedor_url?: string | null;
  foto_fachada_url?: string | null;
  recebedor_nome?: string | null;
}

type EstadoEvento = "feito" | "atual" | "pendente" | "alerta";

interface Evento {
  titulo: string;
  detalhe: string;
  quando?: string | null;
  estado: EstadoEvento;
}

function formatarQuando(quando?: string | null): string | null {
  if (!quando) return null;
  const data = new Date(quando);
  return Number.isFinite(data.getTime()) ? data.toLocaleString("pt-BR") : null;
}

export function LinhaTempoEntrega({
  entrega,
  motoristaNome,
  compacta = false,
}: {
  entrega: EntregaLinhaTempo;
  motoristaNome?: string | null;
  compacta?: boolean;
}) {
  const saiuEm = entrega.data_inicio_rota ?? entrega.rota_inicio_at;
  const gps = frescorGps(entrega);
  const prazo = prazoEntrega(entrega);
  const temAssinatura = Boolean(entrega.assinatura_url);
  const temFoto = Boolean(entrega.foto_recebedor_url || entrega.foto_fachada_url);
  const concluida = Boolean(entrega.entregue_at) || ["entregue", "confirmada", "contestada"].includes(entrega.status);

  const eventos: Evento[] = [
    {
      titulo: "Criada",
      detalhe: `${idadeEntrega(entrega.created_at)} · ${prazo.rotulo}`,
      quando: entrega.created_at,
      estado: "feito",
    },
    {
      titulo: entrega.motorista_id ? "Motorista atribuído" : "Aguardando motorista",
      detalhe: entrega.motorista_id
        ? `${motoristaNome ?? "Motorista definido"} · horário da atribuição não registrado`
        : "Nenhum motorista foi definido para esta entrega",
      estado: entrega.motorista_id ? "feito" : "alerta",
    },
    {
      titulo: saiuEm ? "Saiu para entrega" : "Saída pendente",
      detalhe: saiuEm ? "Rota iniciada pelo motorista" : "A rota ainda não foi iniciada",
      quando: saiuEm,
      estado: saiuEm ? "feito" : entrega.motorista_id ? "atual" : "pendente",
    },
    {
      titulo: "Última posição",
      detalhe: entrega.status === "em_rota"
        ? gps.rotulo
        : entrega.gps_atualizado_em
          ? `Último registro ${idadeEntrega(entrega.gps_atualizado_em)}`
          : "Nenhuma posição registrada",
      quando: entrega.gps_atualizado_em,
      estado: gps.estado === "atual"
        ? "atual"
        : gps.estado === "antigo" || gps.estado === "sem-sinal"
          ? "alerta"
          : entrega.gps_atualizado_em ? "feito" : "pendente",
    },
    {
      titulo: concluida ? "Chegou e concluiu" : "Chegada pendente",
      detalhe: concluida
        ? entrega.recebedor_nome
          ? `Recebido por ${entrega.recebedor_nome}`
          : "Conclusão registrada; horário separado de chegada não existe"
        : "A chegada é registrada na conclusão da entrega",
      quando: entrega.entregue_at,
      estado: concluida ? "feito" : entrega.status === "em_rota" ? "atual" : "pendente",
    },
    {
      titulo: "Assinatura e foto",
      detalhe: temAssinatura || temFoto
        ? [temAssinatura ? "Assinatura registrada" : null, temFoto ? "foto registrada" : null].filter(Boolean).join(" · ")
        : concluida
          ? "Nenhuma assinatura ou foto vinculada"
          : "Serão registradas na conclusão",
      quando: temAssinatura || temFoto ? entrega.entregue_at : null,
      estado: temAssinatura || temFoto ? "feito" : concluida ? "alerta" : "pendente",
    },
  ];

  if (entrega.status === "contestada" || entrega.contestado_at) {
    eventos.push({
      titulo: "Contestada pelo cliente",
      detalhe: entrega.contestacao_motivo || "Motivo não informado",
      quando: entrega.contestado_at,
      estado: "alerta",
    });
  } else if (entrega.status === "cancelada") {
    eventos.push({
      titulo: "Cancelada",
      detalhe: "A entrega não está mais ativa",
      quando: entrega.updated_at,
      estado: "alerta",
    });
  } else {
    eventos.push({
      titulo: entrega.confirmado_at || entrega.status === "confirmada"
        ? "Confirmada pelo cliente"
        : "Confirmação do cliente",
      detalhe: entrega.confirmado_at || entrega.status === "confirmada"
        ? "Recebimento confirmado no link público"
        : concluida
          ? "Aguardando o cliente confirmar ou contestar"
          : "Disponível depois da entrega",
      quando: entrega.confirmado_at,
      estado: entrega.confirmado_at || entrega.status === "confirmada"
        ? "feito"
        : concluida ? "atual" : "pendente",
    });
  }

  const corPonto: Record<EstadoEvento, string> = {
    feito: "border-success bg-success",
    atual: "border-bronze bg-bronze",
    pendente: "border-muted-foreground/40 bg-card",
    alerta: "border-destructive bg-destructive",
  };

  return (
    <ol className={compacta ? "space-y-0" : "space-y-0"} aria-label="Linha do tempo da entrega">
      {eventos.map((evento, indice) => {
        const quando = formatarQuando(evento.quando);
        return (
          <li key={`${evento.titulo}-${indice}`} className="relative flex gap-3 pb-4 last:pb-0">
            {indice < eventos.length - 1 && (
              <span aria-hidden="true" className="absolute left-[5px] top-3 h-[calc(100%-8px)] w-px bg-border" />
            )}
            <span
              aria-hidden="true"
              className={`relative z-10 mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2 ${corPonto[evento.estado]}`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className={`text-sm font-semibold ${evento.estado === "pendente" ? "text-muted-foreground" : ""}`}>
                  {evento.titulo}
                </p>
                {quando && <time className="text-xs tabular-nums text-muted-foreground">{quando}</time>}
              </div>
              <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{evento.detalhe}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
