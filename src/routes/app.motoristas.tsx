import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeletonRows } from "@/components/loading";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmarAcao } from "@/components/confirmar-acao";
import { EstadoErro } from "@/components/estado-erro";
import { formatarMoeda, parseKm } from "@/lib/km";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/app/motoristas")({
  component: MotoristasPage,
});

interface MForm {
  nome: string; cpf: string; rg: string; telefone: string; email: string;
  cnh: string; cnh_categoria: string; cnh_validade: string;
  veiculo: string; placa: string; tipo_veiculo: string; capacidade_carga: string;
  valor_por_km: string;
}
const empty: MForm = { nome:"", cpf:"", rg:"", telefone:"", email:"", cnh:"", cnh_categoria:"", cnh_validade:"", veiculo:"", placa:"", tipo_veiculo:"", capacidade_carga:"", valor_por_km:"" };

function MotoristasPage() {
  const { role, loading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<MForm>(empty);
  const [valorEditando, setValorEditando] = useState<{ id: string; nome: string; valor: string } | null>(null);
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
      const { data, error } = await supabase.from("motoristas").select("id, nome, cpf, rg, telefone, email, data_nascimento, cnh, cnh_categoria, cnh_validade, veiculo, placa, tipo_veiculo, capacidade_carga, status, user_id, created_at, updated_at").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const consultaValores = useQuery({
    queryKey: ["motoristas-valores-km"],
    enabled: role === "admin",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_valores_km_motoristas");
      if (error) throw error;
      return new Map((data ?? []).map((v) => [v.motorista_id, v.valor_por_km]));
    },
  });
  const valoresKm = consultaValores.data;

  const salvarValor = useMutation({
    mutationFn: async ({ id, valor }: { id: string; valor: string }) => {
      const numero = valor.trim() ? parseKm(valor) : null;
      if (valor.trim() && numero == null) throw new Error("Informe um valor por km válido, como 0,85.");
      const { error } = await supabase.rpc("set_valor_km_motorista", {
        _motorista_id: id,
        _valor_por_km: numero,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Valor por km atualizado. Fechamentos já feitos não mudam.");
      qc.invalidateQueries({ queryKey: ["motoristas-valores-km"] });
      setValorEditando(null);
    },
    onError: (e: Error) => toast.error(e.message.includes("valor") ? e.message : "Não foi possível salvar o valor por km. Tente novamente."),
  });

  const create = useMutation({
    mutationFn: async (v: MForm) => {
      const { valor_por_km, ...dados } = v;
      const payload = { ...dados, cnh_validade: v.cnh_validade || null };
      const { data, error } = await supabase.from("motoristas").insert(payload).select("id").single();
      if (error) throw error;
      if (valor_por_km.trim()) {
        const numero = parseKm(valor_por_km);
        if (numero == null) throw new Error("Motorista cadastrado, mas o valor por km é inválido. Edite em R$/km.");
        const { error: erroValor } = await supabase.rpc("set_valor_km_motorista", {
          _motorista_id: data.id,
          _valor_por_km: numero,
        });
        if (erroValor) throw new Error("Motorista cadastrado, mas o valor por km não salvou. Edite em R$/km.");
      }
    },
    onSuccess: () => { toast.success("Motorista cadastrado"); qc.invalidateQueries({ queryKey: ["motoristas"] }); qc.invalidateQueries({ queryKey: ["motoristas-valores-km"] }); setOpen(false); setForm(empty); },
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
          <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">Motoristas</h1>
          <p className="text-sm text-muted-foreground">Cadastro e controle da frota</p>
        </div>
        <button onClick={() => setOpen(true)} className="h-control px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2">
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
            <thead className="border-b bg-muted/45 text-xs uppercase tracking-[0.08em] text-muted-foreground">
              <tr>
                <th className="text-left px-3 py-3 sm:px-4">Nome</th>
                <th className="hidden w-[160px] px-4 py-3 text-left @[640px]:table-cell">Veículo</th>
                <th className="hidden w-[96px] px-4 py-3 text-left @[520px]:table-cell">Placa</th>
                <th className="hidden w-[72px] px-4 py-3 text-left @[820px]:table-cell">CNH</th>
                <th className="hidden w-[110px] px-4 py-3 text-right @[980px]:table-cell">R$/km</th>
                <th className="w-[128px] whitespace-nowrap px-3 py-3 text-left sm:px-4">Status</th>
                <th className="w-[220px] whitespace-nowrap px-3 py-3 text-right sm:px-4">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <TableSkeletonRows cols={7} />}
              {!isLoading && (list ?? []).map((m) => (
                <tr key={m.id} className="border-t transition-colors hover:bg-accent/35">
                  <td className="min-w-0 px-3 py-3 sm:px-4">
                    <div className="truncate font-medium">{m.nome}</div>
                    <div className="truncate text-xs text-muted-foreground">{m.telefone}</div>
                  </td>
                  <td className="hidden truncate px-4 py-3 @[640px]:table-cell">{m.veiculo || "-"}</td>
                  <td className="hidden truncate px-4 py-3 font-mono text-xs @[520px]:table-cell">{m.placa || "-"}</td>
                  <td className="hidden truncate px-4 py-3 @[820px]:table-cell">{m.cnh_categoria || "-"}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums @[980px]:table-cell">
                    {consultaValores.isError ? "Não carregou" : formatarMoeda(valoresKm?.get(m.id))}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 sm:px-4"><StatusBadge status={m.status} /></td>
                  <td className="whitespace-nowrap px-3 py-3 text-right sm:px-4">
                    <button
                      type="button"
                      className="mr-2 min-h-11 rounded-sm border bg-background px-2.5 text-xs font-semibold"
                      onClick={() => setValorEditando({
                        id: m.id,
                        nome: m.nome,
                        valor: valoresKm?.get(m.id) == null ? "" : String(valoresKm.get(m.id)).replace(".", ","),
                      })}
                    >
                      R$/km
                    </button>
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
                      className="min-h-11 max-w-[7.5rem] rounded-sm border bg-background px-2 py-1 text-xs"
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
                <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Nenhum motorista cadastrado.</td></tr>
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] sm:max-w-3xl overflow-y-auto p-0">
          <DialogHeader className="border-b p-4 pr-14 text-left">
            <DialogTitle>Novo Motorista</DialogTitle>
            <DialogDescription>Preencha os dados e confirme para cadastrar.</DialogDescription>
          </DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); create.mutate(form); }} className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {([
                ["nome","Nome completo",true],
                ["cpf","CPF"],["rg","RG"],
                ["telefone","Telefone"],["email","E-mail"],
                ["cnh","CNH"],["cnh_categoria","Categoria CNH"],["cnh_validade","Validade CNH"],
                ["veiculo","Veículo"],["placa","Placa"],
                ["tipo_veiculo","Tipo do veículo"],["capacidade_carga","Capacidade de carga"],["valor_por_km","Valor por km (R$, opcional)"],
              ] as Array<[keyof MForm, string, boolean?]>).map(([k,l,req]) => (
                <div key={k} className="min-w-0">
                  <label htmlFor={`motorista-${k}`} className="text-xs font-medium text-muted-foreground">{l}{req && " *"}</label>
                  <input
                    id={`motorista-${k}`}
                    required={req}
                    type={k === "cnh_validade" ? "date" : "text"}
                    inputMode={k === "valor_por_km" ? "decimal" : undefined}
                    placeholder={k === "valor_por_km" ? "Ex.: 0,85" : undefined}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                    className="mt-1 h-control w-full min-w-0 px-3 campo"
                  />
                </div>
              ))}
              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} className="h-control px-4 rounded-md border bg-card shadow-xs hover:bg-muted text-sm">Cancelar</button>
                <button disabled={create.isPending} type="submit" className="h-control px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2 disabled:opacity-60">
                  {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Cadastrar
                </button>
              </div>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={valorEditando != null} onOpenChange={(aberto) => { if (!aberto) setValorEditando(null); }}>
        <DialogContent className="max-w-md p-0">
          <DialogHeader className="border-b p-4 pr-14 text-left">
            <DialogTitle>Valor por km</DialogTitle>
            <DialogDescription>
              {valorEditando?.nome}. Vale para jornadas fechadas a partir de agora. Fechamentos anteriores mantêm o valor aplicado.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (valorEditando) salvarValor.mutate({ id: valorEditando.id, valor: valorEditando.valor });
            }}
          >
            <label className="block">
              <span className="text-sm font-semibold">R$ por km</span>
              <input
                autoFocus
                inputMode="decimal"
                value={valorEditando?.valor ?? ""}
                onChange={(e) => setValorEditando((atual) => atual ? { ...atual, valor: e.target.value } : atual)}
                placeholder="Ex.: 0,85"
                className="campo mt-1 min-h-12 w-full px-3 text-base tabular-nums"
              />
              <span className="mt-1 block text-xs text-muted-foreground">Deixe vazio para remover o valor padrão.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="min-h-11 rounded-md border px-4 text-sm font-semibold" onClick={() => setValorEditando(null)}>
                Cancelar
              </button>
              <button type="submit" disabled={salvarValor.isPending} className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                {salvarValor.isPending ? "Salvando..." : "Salvar valor"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
