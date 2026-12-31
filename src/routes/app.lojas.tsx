import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Store, Plus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/lojas")({
  component: LojasPage,
});

interface LojaForm {
  razao_social: string; nome_fantasia: string; cnpj: string;
  telefone: string; email: string; endereco: string;
  cidade: string; estado: string; responsavel: string;
}

const empty: LojaForm = {
  razao_social: "", nome_fantasia: "", cnpj: "", telefone: "", email: "",
  endereco: "", cidade: "", estado: "", responsavel: "",
};

function LojasPage() {
  const { role, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<LojaForm>(empty);

  const { data: lojas, isLoading } = useQuery({
    queryKey: ["lojas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("lojas").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async (v: LojaForm) => {
      const { error } = await supabase.from("lojas").insert(v);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Loja cadastrada"); qc.invalidateQueries({ queryKey: ["lojas"] }); setOpen(false); setForm(empty); },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "ativa" | "inativa" }) => {
      const { error } = await supabase.from("lojas").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Status atualizado"); qc.invalidateQueries({ queryKey: ["lojas"] }); },
  });

  if (authLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (role !== "admin") {
    return <div className="text-muted-foreground">Acesso restrito ao administrador.</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="micro-label">Cadastro</p>
          <h1 className="mt-1 font-serif text-[30px] font-medium leading-tight">Lojas</h1>
          <p className="text-sm text-muted-foreground">Gerencie as lojas que utilizam a plataforma</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Nova Loja
        </button>
      </div>

      <div className="bg-card border rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-card text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Nome Fantasia</th>
                <th className="text-left px-4 py-3 hidden md:table-cell">CNPJ</th>
                <th className="text-left px-4 py-3 hidden lg:table-cell">Cidade/UF</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <TableSkeletonRows cols={5} />}
              {!isLoading && (lojas ?? []).map((l) => (
                <tr key={l.id} className="border-t transition-colors hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <div className="font-medium">{l.nome_fantasia}</div>
                    <div className="text-xs text-muted-foreground">{l.razao_social}</div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">{l.cnpj || "—"}</td>
                  <td className="px-4 py-3 hidden lg:table-cell">{l.cidade ? `${l.cidade}/${l.estado}` : "—"}</td>
                  <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => toggleStatus.mutate({ id: l.id, status: l.status === "ativa" ? "inativa" : "ativa" })}
                      className="text-xs text-primary hover:underline"
                    >
                      {l.status === "ativa" ? "Inativar" : "Ativar"}
                    </button>
                  </td>
                </tr>
              ))}
              {!isLoading && (lojas ?? []).length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Nenhuma loja cadastrada.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-card rounded-md w-full max-w-2xl shadow-md border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-semibold">Nova Loja</h3>
              <button onClick={() => setOpen(false)} className="p-1 hover:bg-muted rounded"><X className="w-4 h-4" /></button>
            </div>
            <form
              onSubmit={(e) => { e.preventDefault(); create.mutate(form); }}
              className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {([
                ["razao_social", "Razão Social", true],
                ["nome_fantasia", "Nome Fantasia", true],
                ["cnpj", "CNPJ"],
                ["telefone", "Telefone"],
                ["email", "E-mail"],
                ["responsavel", "Responsável"],
                ["endereco", "Endereço"],
                ["cidade", "Cidade"],
                ["estado", "Estado (UF)"],
              ] as Array<[keyof LojaForm, string, boolean?]>).map(([key, label, required]) => (
                <div key={key} className={key === "endereco" ? "md:col-span-2" : ""}>
                  <label className="text-xs font-medium text-muted-foreground">{label}{required && " *"}</label>
                  <input
                    required={required}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    className="mt-1 w-full h-10 px-3 rounded-[4px] border border-input bg-card focus:outline-none focus:ring-2 focus:ring-ring/60"
                  />
                </div>
              ))}
              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="h-10 px-4 rounded-md border hover:bg-muted text-sm">Cancelar</button>
                <button disabled={create.isPending} type="submit" className="h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2 disabled:opacity-60">
                  {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Cadastrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
