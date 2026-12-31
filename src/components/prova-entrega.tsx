import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { EntregaSemTelefone } from "@/lib/entrega-select";
import { codigoProva } from "@/lib/prova";

export function useCodigoProva(entrega: EntregaSemTelefone) {
  return useQuery({
    queryKey: ["codigo-prova", entrega.id, entrega.entregue_at, entrega.updated_at],
    enabled: !!entrega.entregue_at,
    queryFn: async () => {
      const { data } = await supabase.from("evidencias").select("tipo, url").eq("entrega_id", entrega.id);
      return codigoProva(entrega, data ?? []);
    },
  });
}

export function ProvaEntregaCard({ entrega }: { entrega: EntregaSemTelefone }) {
  const { data: codigo, isLoading } = useCodigoProva(entrega);
  if (!entrega.entregue_at) return null;
  const url = typeof window !== "undefined"
    ? `${window.location.origin}/verificar?protocolo=${encodeURIComponent(entrega.protocolo)}`
    : `/verificar?protocolo=${encodeURIComponent(entrega.protocolo)}`;
  return (
    <section className="painel p-5" aria-label="Prova da entrega">
      <h3 className="text-sm font-semibold">Prova da entrega</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Código calculado dos dados e das evidências. Quem contestar pode conferir na página de verificação.
      </p>
      <p className="mt-3 break-all font-mono text-base font-semibold tracking-wide">{isLoading ? "Calculando..." : codigo ?? "-"}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!codigo}
          onClick={() => { if (codigo) void navigator.clipboard.writeText(codigo).then(() => toast.success("Código copiado.")); }}
          className="flex h-10 items-center gap-2 campo px-3 text-sm font-medium disabled:opacity-50"
        >
          <Copy className="h-4 w-4" /> Copiar código
        </button>
        <a href={url} target="_blank" rel="noreferrer" className="flex h-10 items-center campo px-3 text-sm font-medium">
          Abrir verificação
        </a>
      </div>
    </section>
  );
}
