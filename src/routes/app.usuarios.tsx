import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { listUsers, createUserAsAdmin, deleteUserAsAdmin } from "@/lib/admin-users.functions";
import { Plus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmarAcao } from "@/components/confirmar-acao";
import { EstadoErro } from "@/components/estado-erro";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/app/usuarios")({
  component: UsuariosPage,
});

type NewForm = {
  nome: string;
  email: string;
  password: string;
  role: "loja" | "motorista" | "admin";
  loja_id: string;
  motorista_id: string;
};

const empty: NewForm = { nome: "", email: "", password: "", role: "loja", loja_id: "", motorista_id: "" };

function UsuariosPage() {
  const { role, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<NewForm>(empty);

  const list = useServerFn(listUsers);
  const createFn = useServerFn(createUserAsAdmin);
  const deleteFn = useServerFn(deleteUserAsAdmin);

  useEffect(() => {
    if (!loading && role !== "admin") router.navigate({ to: "/app", replace: true });
  }, [loading, role, router]);

  const {
    data: users,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => list({}),
    enabled: role === "admin",
  });

  const { data: lojas } = useQuery({
    queryKey: ["lojas-select"],
    queryFn: async () => {
      const { data } = await supabase.from("lojas").select("id, nome_fantasia").order("nome_fantasia");
      return data ?? [];
    },
    enabled: role === "admin",
  });

  const { data: motoristas } = useQuery({
    queryKey: ["motoristas-select"],
    queryFn: async () => {
      const { data } = await supabase.from("motoristas").select("id, nome").order("nome");
      return data ?? [];
    },
    enabled: role === "admin",
  });

  const create = useMutation({
    mutationFn: async (v: NewForm) =>
      createFn({
        data: {
          nome: v.nome,
          email: v.email,
          password: v.password,
          role: v.role,
          loja_id: v.role === "loja" ? v.loja_id || null : null,
          motorista_id: v.role === "motorista" ? v.motorista_id || null : null,
        },
      }),
    onSuccess: () => {
      toast.success("Usuário criado");
      setOpen(false);
      setForm(empty);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (user_id: string) => deleteFn({ data: { user_id } }),
    onSuccess: () => {
      toast.success("Usuário excluído");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: () => toast.error("Não foi possível excluir o usuário. O acesso continua como estava; tente novamente."),
  });

  if (loading || role !== "admin") {
    return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  const roleLabel = (r: string) => ({ admin: "Administrador", loja: "Loja", motorista: "Motorista" }[r] ?? r);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="micro-label">Administração</p>
          <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">Usuários</h1>
          <p className="text-sm text-muted-foreground">Cadastre e remova usuários de Loja, Motorista ou Admin.</p>
        </div>
        <button onClick={() => setOpen(true)}
          className="h-control px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2">
          <Plus className="w-4 h-4" /> Cadastrar Novo
        </button>
      </div>

      {isError && !users ? (
        <EstadoErro
          titulo="Não foi possível carregar os usuários"
          descricao="A lista foi ocultada para não parecer que nenhum usuário tem acesso ao PDE."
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
                <th className="hidden w-[240px] px-4 py-3 text-left @[620px]:table-cell">E-mail</th>
                <th className="w-[112px] whitespace-nowrap px-3 py-3 text-left sm:px-4">Perfil</th>
                <th className="hidden w-[180px] px-4 py-3 text-left @[860px]:table-cell">Vínculo</th>
                <th className="w-[88px] whitespace-nowrap px-3 py-3 text-right sm:px-4">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={5} className="px-4 py-8 text-center"><Loader2 className="w-4 h-4 animate-spin inline" /></td></tr>
              )}
              {(users ?? []).map((u) => {
                const vinc =
                  u.role === "loja" ? (lojas ?? []).find((l) => l.id === u.loja_id)?.nome_fantasia :
                  u.role === "motorista" ? (motoristas ?? []).find((m) => m.id === u.motorista_id)?.nome : "-";
                return (
                  <tr key={u.user_id} className="border-t">
                    <td className="min-w-0 px-3 py-3 sm:px-4">
                      <span className="block truncate">{u.nome ?? "-"}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground @[620px]:hidden">{u.email ?? "-"}</span>
                    </td>
                    <td className="hidden truncate px-4 py-3 @[620px]:table-cell" title={u.email ?? undefined}>{u.email ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-3 sm:px-4">
                      <span className="px-2 py-0.5 rounded text-xs bg-muted">{roleLabel(u.role)}</span>
                    </td>
                    <td className="hidden truncate px-4 py-3 text-muted-foreground @[860px]:table-cell">{vinc ?? "-"}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right sm:px-4">
                      <ConfirmarAcao
                        titulo="Excluir este usuário?"
                        descricao={`${u.nome ?? "Usuário"} (${u.email ?? "sem e-mail"}) perde o acesso ao PDE. Lojas, motoristas e entregas já registrados não são apagados.`}
                        rotuloConfirmar="Sim, excluir usuário"
                        pendente={remove.isPending}
                        onConfirmar={() => remove.mutate(u.user_id)}
                      >
                        <button
                          type="button"
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                          title="Excluir"
                          aria-label={`Excluir usuário ${u.email ?? u.nome ?? ""}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </ConfirmarAcao>
                    </td>
                  </tr>
                );
              })}
              {!isLoading && (users?.length ?? 0) === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Nenhum usuário cadastrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] sm:max-w-lg overflow-y-auto p-0">
          <DialogHeader className="border-b p-4 pr-14 text-left">
            <DialogTitle>Cadastrar novo usuário</DialogTitle>
            <DialogDescription>Preencha os dados e confirme para cadastrar.</DialogDescription>
          </DialogHeader>
            <form
              onSubmit={(e) => { e.preventDefault(); create.mutate(form); }}
              className="p-4 space-y-3"
            >
              <Field label="Nome completo *" id="usuario-nome">
                <input id="usuario-nome" required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  className="h-control w-full px-3 campo" />
              </Field>
              <Field label="E-mail *" id="usuario-email">
                <input id="usuario-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="h-control w-full px-3 campo" />
              </Field>
              <Field label="Senha * (mín. 6 caracteres)" id="usuario-senha">
                <input id="usuario-senha" type="password" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="h-control w-full px-3 campo" />
              </Field>
              <Field label="Tipo de usuário *" id="usuario-tipo">
                <select id="usuario-tipo" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as NewForm["role"] })}
                  className="h-control w-full px-3 campo">
                  <option value="loja">Loja</option>
                  <option value="motorista">Motorista</option>
                  <option value="admin">Administrador</option>
                </select>
              </Field>
              {form.role === "loja" && (
                <Field label="Vincular à loja" id="usuario-loja">
                  <select id="usuario-loja" value={form.loja_id} onChange={(e) => setForm({ ...form, loja_id: e.target.value })}
                    className="h-control w-full px-3 campo">
                    <option value="">Nenhum</option>
                    {(lojas ?? []).map((l) => <option key={l.id} value={l.id}>{l.nome_fantasia}</option>)}
                  </select>
                </Field>
              )}
              {form.role === "motorista" && (
                <Field label="Vincular ao motorista" id="usuario-motorista">
                  <select id="usuario-motorista" value={form.motorista_id} onChange={(e) => setForm({ ...form, motorista_id: e.target.value })}
                    className="h-control w-full px-3 campo">
                    <option value="">Nenhum</option>
                    {(motoristas ?? []).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                </Field>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t">
                <button type="button" onClick={() => setOpen(false)} className="h-control px-4 rounded-md border text-sm">Cancelar</button>
                <button type="submit" disabled={create.isPending}
                  className="h-control px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary-hover flex items-center gap-2 disabled:opacity-60">
                  {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Criar usuário
                </button>
              </div>
            </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
