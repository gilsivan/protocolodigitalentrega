import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Plus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmarAcao } from "@/components/confirmar-acao";
import { EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/app/motoristas")({
  component: MotoristasPage,
});

interface MForm {
  nome: string; cpf: string; rg: string; telefone: string; email: string;
  cnh: string; cnh_categoria: string; cnh_validade: string;
  veiculo: string; placa: string; tipo_veiculo: string; capacidade_carga: string;
}
const empty: MForm = { nome:"", cpf:"", rg:"", telefone:"", email:"", cnh:"", cnh_categoria:"", cnh_validade:"", veiculo:"", placa:"", tipo_veiculo:"", capacidade_carga:"" };

function MotoristasPage() {
  const { role, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<MForm>(empty);
  const [statusPendente, setStatusPendente] = useState<{
    id: string;
    nome: string;
    status: "inativo" | "afastado";
  } | null>(null);

  const {
    data: list,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["motoristas"],
    enabled: role === "admin",
    queryFn: async () => {
      const { data, error } = await supabase.from("motoristas").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async (v: MForm) => {
      const payload = { ...v, cnh_validade: v.cnh_validade || null };
      const { error } = await supabase.from("motoristas").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Motorista cadastrado"); qc.invalidateQueries({ queryKey: ["motoristas"] }); setOpen(false); setForm(empty); },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "ativo"|"inativo"|"ferias"|"afastado" }) => {
      const { error } = await supabase.from("motoristas").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Status atualizado"); qc.invalidateQueries({ queryKey: ["motoristas"] }); },
    onError: () => toast.error("Não foi possível alterar o status do motorista. Nada foi alterado; tente novamente."),
  });

  if (authLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (role !== "admin") return <div className="text-muted-foreground">Acesso restrito ao administrador.</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="micro-label">Cadastro</p>
          <h1 className="mt-1 font-serif text-[30px] font-medium leading-tight">Motoristas</h1>
          <p className="text-sm text-muted-foreground">Cadastro e controle da frota</p>
        </div>
        <button onClick={() => setOpen(true)} className="h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2">
          <Plus className="w-4 h-4" /> Novo Motorista
        </button>
      </div>

      {isError && !list ? (
        <EstadoErro
          titulo="Não foi possível carregar os motoristas"
          descricao="A lista foi ocultada para não parecer que nenhum motorista está cadastrado ou disponível."
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      ) : (
      <div className="painel overflow-hidden">
        <div className="@container overflow-x-hidden">
          <table className="w-full table-fixed text-sm">
            <thead className="border-b bg-muted/45 text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="text-left px-3 py-3 sm:px-4">Nome</th>
                <th className="hidden w-[160px] px-4 py-3 text-left @[640px]:table-cell">Veículo</th>
                <th className="hidden w-[96px] px-4 py-3 text-left @[520px]:table-cell">Placa</th>
                <th className="hidden w-[72px] px-4 py-3 text-left @[820px]:table-cell">CNH</th>
                <th className="w-[128px] whitespace-nowrap px-3 py-3 text-left sm:px-4">Status</th>
                <th className="w-[148px] whitespace-nowrap px-3 py-3 text-right sm:px-4">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <TableSkeletonRows cols={6} />}
              {!isLoading && (list ?? []).map((m) => (
                <tr key={m.id} className="border-t transition-colors hover:bg-accent/35">
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <div className="truncate font-medium">{m.nome}</div>
                    <div className="truncate text-xs text-muted-foreground">{m.telefone}</div>
                  </td>
                  <td className="hidden truncate px-4 py-3 @[640px]:table-cell">{m.veiculo || "-"}</td>
                  <td className="hidden truncate px-4 py-3 font-mono text-xs @[520px]:table-cell">{m.placa || "-"}</td>
                  <td className="hidden truncate px-4 py-3 @[820px]:table-cell">{m.cnh_categoria || "-"}</td>
                  <td className="whitespace-nowrap px-3 py-3 sm:px-4"><StatusBadge status={m.status} /></td>
                  <td className="whitespace-nowrap px-3 py-3 text-right sm:px-4">
                    <select
                      aria-label={`Status de ${m.nome}`}
                      value={m.status}
                      onChange={(e) => {
                        const status = e.target.value as "ativo" | "inativo" | "ferias" | "afastado";
                        if (status === "inativo" || status === "afastado") {
                          setStatusPendente({ id: m.id, nome: m.nome, status });
                        } else {
                          updateStatus.mutate({ id: m.id, status });
                        }
                      }}
                      className="min-h-11 max-w-[7.5rem] rounded-[9px] border bg-background px-2 py-1 text-xs"
                    >
                      <option value="ativo">Ativo</option>
                      <option value="inativo">Inativo</option>
                      <option value="ferias">Férias</option>
                      <option value="afastado">Afastado</option>
                    </select>
                  </td>
                </tr>
              ))}
              {!isLoading && (list ?? []).length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Nenhum motorista cadastrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <ConfirmarAcao
        aberto={statusPendente != null}
        onAbertoChange={(aberto) => { if (!aberto) setStatusPendente(null); }}
        titulo={statusPendente?.status === "inativo" ? "Inativar este motorista?" : "Afastar este motorista?"}
        descricao={statusPendente
          ? `${statusPendente.nome} sai da lista de motoristas disponíveis para novas entregas. Entregas já atribuídas e o histórico continuam no sistema.`
          : ""}
        rotuloConfirmar={statusPendente?.status === "inativo" ? "Sim, inativar motorista" : "Sim, afastar motorista"}
        pendente={updateStatus.isPending}
        onConfirmar={() => {
          if (!statusPendente) return;
          updateStatus.mutate(
            { id: statusPendente.id, status: statusPendente.status },
            { onSettled: () => setStatusPendente(null) },
          );
        }}
      />

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-card rounded-md w-full max-w-3xl shadow-md border max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-card">
              <h3 className="font-semibold">Novo Motorista</h3>
              <button onClick={() => setOpen(false)} className="p-1 hover:bg-muted rounded"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); create.mutate(form); }} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {([
                ["nome","Nome completo",true],
                ["cpf","CPF"],["rg","RG"],
                ["telefone","Telefone"],["email","E-mail"],
                ["cnh","CNH"],["cnh_categoria","Categoria CNH"],["cnh_validade","Validade CNH"],
                ["veiculo","Veículo"],["placa","Placa"],
                ["tipo_veiculo","Tipo do veículo"],["capacidade_carga","Capacidade de carga"],
              ] as Array<[keyof MForm, string, boolean?]>).map(([k,l,req]) => (
                <div key={k} className="min-w-0">
                  <label className="text-xs font-medium text-muted-foreground">{l}{req && " *"}</label>
                  <input
                    required={req}
                    type={k === "cnh_validade" ? "date" : "text"}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                    className="mt-1 h-10 w-full min-w-0 px-3 campo"
                  />
                </div>
              ))}
              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="h-10 px-4 rounded-[10px] border bg-card shadow-xs hover:bg-muted text-sm">Cancelar</button>
                <button disabled={create.isPending} type="submit" className="h-10 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2 disabled:opacity-60">
                  {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Cadastrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
