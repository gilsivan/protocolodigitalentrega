import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { IconAlerta, IconConfirmado, IconSeloPde } from "@/components/icones";
import { LinksLegais } from "@/components/pagina-legal";

export const Route = createFileRoute("/verificar")({
  head: () => ({
    meta: [
      { title: "Verificar prova de entrega · PDE" },
      { name: "description", content: "Confira se o comprovante de entrega combina com o registro guardado no PDE." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VerificarProva,
});

interface Resultado {
  valido: boolean;
  protocolo?: string;
  numero_pedido?: string | number;
  loja_nome?: string | null;
  motorista_nome?: string | null;
  cliente_nome?: string;
  cidade?: string | null;
  estado?: string | null;
  entregue_at?: string;
  recebedor_nome?: string | null;
  status?: string;
}

function VerificarProva() {
  const busca = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const [protocolo, setProtocolo] = useState(busca?.get("protocolo") ?? "");
  const [codigo, setCodigo] = useState("");
  const verificar = useMutation({
    mutationFn: async (): Promise<Resultado> => {
      const { data, error } = await supabase.rpc("verificar_prova", {
        _protocolo: protocolo.trim(),
        _codigo: codigo.trim(),
      });
      if (error) throw error;
      return (data as Resultado | null) ?? { valido: false };
    },
  });
  const r = verificar.data;

  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <header>
          <p className="micro-label flex items-center gap-2"><IconSeloPde className="h-6 w-6 text-bronze" /> PDE · Protocolo Digital de Entrega</p>
          <h1 className="mt-2 font-serif text-[32px] font-medium leading-tight">Verificar prova de entrega</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Digite o protocolo e o código impressos no comprovante. Se combinarem com o registro guardado, mostramos o resumo da entrega.
          </p>
        </header>

        <form
          className="painel space-y-4 p-5"
          onSubmit={(e) => { e.preventDefault(); verificar.mutate(); }}
        >
          <div>
            <label htmlFor="protocolo" className="text-sm font-medium">Protocolo</label>
            <input id="protocolo" required value={protocolo} onChange={(e) => setProtocolo(e.target.value)} placeholder="PROT-20261231-100000" className="campo mt-1 h-12 w-full px-3 font-mono" />
          </div>
          <div>
            <label htmlFor="codigo" className="text-sm font-medium">Código de verificação</label>
            <input id="codigo" required value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" className="campo mt-1 h-12 w-full px-3 font-mono uppercase" autoComplete="off" />
          </div>
          <button type="submit" disabled={verificar.isPending} className="flex h-12 w-full items-center justify-center gap-2 rounded-[11px] bg-primary font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">
            {verificar.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            {verificar.isPending ? "Conferindo..." : "Conferir código"}
          </button>
          {verificar.isError && <p className="text-sm text-destructive" role="alert">Não foi possível conferir agora. Tente de novo em instantes.</p>}
        </form>

        {r?.valido && (
          <section className="painel border-l-4 border-l-success p-5" aria-live="polite">
            <h2 className="flex items-center gap-2 font-semibold text-success"><IconConfirmado className="h-5 w-5" /> Código confere com o registro</h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div><dt className="micro-label">Protocolo</dt><dd className="font-mono font-medium">{r.protocolo}</dd></div>
              <div><dt className="micro-label">Pedido</dt><dd className="font-medium">{r.numero_pedido}</dd></div>
              <div><dt className="micro-label">Loja</dt><dd>{r.loja_nome ?? "-"}</dd></div>
              <div><dt className="micro-label">Motorista</dt><dd>{r.motorista_nome ?? "-"}</dd></div>
              <div><dt className="micro-label">Cliente</dt><dd>{r.cliente_nome}</dd></div>
              <div><dt className="micro-label">Cidade</dt><dd>{[r.cidade, r.estado].filter(Boolean).join("/") || "-"}</dd></div>
              <div><dt className="micro-label">Entregue em</dt><dd>{r.entregue_at ? new Date(r.entregue_at).toLocaleString("pt-BR") : "-"}</dd></div>
              <div><dt className="micro-label">Recebido por</dt><dd>{r.recebedor_nome ?? "-"}</dd></div>
            </dl>
          </section>
        )}
        {r && !r.valido && (
          <section className="painel border-l-4 border-l-warning p-5" aria-live="polite">
            <h2 className="flex items-center gap-2 font-semibold"><IconAlerta className="h-5 w-5 text-warning" /> Código não confere</h2>
            <p className="mt-2 text-sm text-muted-foreground">Confira se digitou o protocolo e o código exatamente como estão no comprovante. Se estiverem certos, o registro pode ter mudado depois da impressão. Fale com a loja.</p>
          </section>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          Esta conferência mostra que os dados do comprovante combinam com o registro atual no PDE. Ela não substitui assinatura digital certificada nem documento fiscal.
        </p>
        <footer className="border-t pt-4 text-xs text-muted-foreground"><LinksLegais /></footer>
      </div>
    </main>
  );
}
