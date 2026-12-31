import { useQuery } from "@tanstack/react-query";
import { IconImprimir } from "@/components/icones";
import { supabase } from "@/integrations/supabase/client";
import type { EntregaSemTelefone } from "@/lib/entrega-select";
import { formatarChaveNfe, rotuloNotaFiscal } from "@/lib/nfe";
import { useCodigoProva } from "@/components/prova-entrega";
import { formatarCnpj, nomeEmpresa, useEmpresaPublica } from "@/lib/empresa";

type EntregaRow = EntregaSemTelefone;

export interface ComprovanteDados {
  entrega: EntregaRow;
  lojaNome?: string | null;
  motoristaNome?: string | null;
  motoristaVeiculo?: string | null;
  motoristaPlaca?: string | null;
  /** Link público do cliente (só admin/loja têm acesso ao token). */
  publicLink?: string;
  /**
   * Telefone do cliente (só admin/loja, via RPC). Quando undefined :
   * comprovante impresso pelo motorista: o campo nem aparece (LGPD).
   */
  clienteTelefone?: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  motorista_atribuido: "Atribuída",
  em_preparacao: "Em preparação",
  em_rota: "Em rota",
  entregue: "Entregue",
  confirmada: "Confirmada pelo cliente",
  contestada: "Contestada pelo cliente",
  cancelada: "Cancelada",
};

function fmtDataHora(v: string | null | undefined): string {
  return v ? new Date(v).toLocaleString("pt-BR") : "-";
}
function fmtCoord(lat: number | null, lng: number | null): string {
  return lat != null && lng != null ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : "-";
}
function fmtDuracao(seg: number | null): string {
  if (!seg) return "-";
  if (seg < 60) return `${seg}s`;
  const m = Math.floor(seg / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}min`;
}

export function BotaoImprimir({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`flex h-10 items-center gap-2 rounded-[11px] border border-input bg-card px-4 text-sm font-medium shadow-xs transition-all hover:-translate-y-px hover:bg-muted/60 hover:shadow-sm print:hidden ${className}`}
    >
      <IconImprimir className="h-4 w-4" /> Imprimir / PDF
    </button>
  );
}

/**
 * Comprovante em folha A4 (window.print -> salvar como PDF).
 * Invisível na tela; na impressão substitui toda a interface.
 * Assinatura/foto vêm de public.evidencias (data URL) ou dos campos
 * assinatura_url/foto_*_url da entrega, quando existirem.
 */
export function ComprovanteImpressao({ entrega: e, lojaNome, motoristaNome, motoristaVeiculo, motoristaPlaca, publicLink, clienteTelefone }: ComprovanteDados) {
  const { data: evidencias } = useQuery({
    queryKey: ["evidencias", e.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("evidencias")
        .select("tipo, url, created_at")
        .eq("entrega_id", e.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });
  const { data: ocorrencias } = useQuery({
    queryKey: ["ocorrencias", e.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("ocorrencias")
        .select("numero, motivo, observacoes, status, created_at")
        .eq("entrega_id", e.id)
        .order("created_at", { ascending: true });
      return data ?? [];
    },
  });

  const { data: codigoVerificacao } = useCodigoProva(e);
  const { data: empresa } = useEmpresaPublica();
  const empresaNome = nomeEmpresa(empresa);
  const empresaCnpj = formatarCnpj(empresa?.cnpj);
  const assinatura = evidencias?.find((v) => v.tipo === "assinatura")?.url ?? e.assinatura_url;
  const foto = evidencias?.find((v) => v.tipo === "foto")?.url ?? e.foto_recebedor_url ?? e.foto_fachada_url;
  const endereco = [e.endereco, e.cidade && `${e.cidade}/${e.estado ?? ""}`, e.cep && `CEP ${e.cep}`]
    .filter(Boolean)
    .join(", ");

  return (
    <article className="folha-impressao hidden print:block" aria-hidden="true">
      <header className="border-b-2 border-[#1c1a17] pb-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6b6257]">PDE · Protocolo Digital de Entrega</p>
        {(empresaNome || empresaCnpj || empresa?.endereco) && (
          <p className="mt-1 text-sm text-[#1c1a17]">
            {empresaNome && <strong>{empresaNome}</strong>}
            {empresaCnpj && <span>{empresaNome ? " · " : ""}CNPJ {empresaCnpj}</span>}
            {empresa?.endereco && <span className="block text-xs text-[#6b6257]">{empresa.endereco}</span>}
          </p>
        )}
        <h1 className="mt-2 font-serif text-[28px] font-medium leading-tight text-[#1c1a17]">Comprovante de entrega</h1>
        <div className="mt-2 flex flex-wrap gap-x-8 gap-y-1 text-sm text-[#1c1a17]">
          <span>Protocolo <strong className="font-mono tabular-nums">{e.protocolo}</strong></span>
          <span>Pedido <strong className="tabular-nums">{e.numero_pedido}</strong></span>
          <span>Status <strong>{STATUS_LABEL[e.status] ?? e.status}</strong></span>
        </div>
      </header>

      <Secao titulo="Destinatário">
        <Campo label="Cliente" valor={e.cliente_nome} />
        <Campo label="Documento" valor={e.cliente_documento} />
        {clienteTelefone !== undefined && <Campo label="Telefone" valor={clienteTelefone} />}
        <Campo label="Endereço" valor={endereco} largo />
        <Campo label="Produtos" valor={e.produtos} largo />
        {e.chave_nfe && (
          <Campo
            label={`Chave NF-e${rotuloNotaFiscal(e.chave_nfe) ? ` · ${rotuloNotaFiscal(e.chave_nfe)}` : ""}`}
            valor={formatarChaveNfe(e.chave_nfe)}
            largo
          />
        )}
        <Campo label="Quantidade" valor={e.quantidade != null ? String(e.quantidade) : null} />
        <Campo label="Observações" valor={e.observacoes} largo />
      </Secao>

      <Secao titulo="Operação">
        <Campo label="Loja" valor={lojaNome} />
        <Campo
          label="Motorista"
          valor={motoristaNome ? [motoristaNome, motoristaVeiculo, motoristaPlaca].filter(Boolean).join(" · ") : null}
        />
        <Campo label="Criada em" valor={fmtDataHora(e.created_at)} />
        <Campo label="Data prevista" valor={e.data_prevista ? new Date(e.data_prevista).toLocaleDateString("pt-BR") : null} />
        <Campo label="Início da rota" valor={fmtDataHora(e.data_inicio_rota ?? e.rota_inicio_at)} />
        <Campo label="Fim da rota" valor={fmtDataHora(e.data_fim_rota ?? e.rota_fim_at)} />
        <Campo label="Tempo de rota" valor={fmtDuracao(e.tempo_conclusao_segundos)} />
        <Campo label="Km registrados" valor={e.km_total != null ? Number(e.km_total).toFixed(1) : null} />
        <Campo label="GPS início da rota" valor={fmtCoord(e.lat_inicial, e.lng_inicial)} />
        <Campo label="GPS entrega" valor={fmtCoord(e.lat_entrega ?? e.lat_final, e.lng_entrega ?? e.lng_final)} />
      </Secao>

      <Secao titulo="Confirmação">
        <Campo label="Recebedor" valor={e.recebedor_nome} />
        <Campo label="Documento do recebedor" valor={e.recebedor_documento} />
        <Campo label="Entregue em" valor={fmtDataHora(e.entregue_at)} />
        <Campo label="Confirmado pelo cliente em" valor={fmtDataHora(e.confirmado_at)} />
        <Campo label="Observações da entrega" valor={e.entrega_observacoes} largo />
        {e.contestado_at && <Campo label="Contestação" valor={`${fmtDataHora(e.contestado_at)}. ${e.contestacao_motivo ?? ""}`} largo />}
      </Secao>

      {(assinatura || foto) && (
        <section className="mt-6">
          <h2 className="border-b border-[#d8d2c7] pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6b6257]">Evidências</h2>
          <div className="mt-3 flex flex-wrap gap-6">
            {assinatura && (
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assinatura} alt="Assinatura do recebedor" className="h-28 w-72 border border-[#d8d2c7] bg-white object-contain" />
                <figcaption className="mt-1 text-xs text-[#6b6257]">Assinatura do recebedor</figcaption>
              </figure>
            )}
            {foto && (
              <figure>
                <img src={foto} alt="Foto de evidência da entrega" className="h-40 w-56 border border-[#d8d2c7] object-cover" />
                <figcaption className="mt-1 text-xs text-[#6b6257]">Foto de evidência</figcaption>
              </figure>
            )}
          </div>
        </section>
      )}

      {ocorrencias && ocorrencias.length > 0 && (
        <Secao titulo="Ocorrências">
          {ocorrencias.map((o) => (
            <Campo
              key={o.numero}
              label={`${o.numero} · ${fmtDataHora(o.created_at)}`}
              valor={[o.motivo, o.observacoes].filter(Boolean).join(", ")}
              largo
            />
          ))}
        </Secao>
      )}

      <footer className="mt-8 border-t border-[#d8d2c7] pt-3 text-xs text-[#6b6257]">
        {publicLink && (
          <p className="mb-1 break-all">
            Acompanhamento e confirmação do cliente: <span className="font-mono">{publicLink}</span>
          </p>
        )}
        {codigoVerificacao && (
          <p className="mb-1">
            Código de verificação: <strong className="font-mono text-sm tracking-wide text-[#1c1a17]">{codigoVerificacao}</strong>
            <br />
            Confira em <span className="font-mono">{typeof window !== "undefined" ? window.location.origin : ""}/verificar?protocolo={e.protocolo}</span> com o protocolo e este código.
            Se algum dado da entrega mudar no sistema, o código deixa de conferir.
          </p>
        )}
        <p>
          Documento gerado em {new Date().toLocaleString("pt-BR")} pelo Protocolo Digital de Entrega · Protocolo{" "}
          <span className="font-mono tabular-nums">{e.protocolo}</span>
        </p>
      </footer>
    </article>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="border-b border-[#d8d2c7] pb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6b6257]">{titulo}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-3 text-sm text-[#1c1a17]">{children}</dl>
    </section>
  );
}

function Campo({ label, valor, largo }: { label: string; valor: string | null | undefined; largo?: boolean }) {
  return (
    <div className={largo ? "col-span-2" : undefined}>
      <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6b6257]">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap tabular-nums">{valor || "-"}</dd>
    </div>
  );
}
