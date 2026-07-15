import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Package, Loader2, User, Truck } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/entregas/nova")({
  component: NovaEntrega,
});

interface Form {
  numero_pedido: string; cliente_nome: string; cliente_documento: string;
  cliente_telefone: string; cliente_email: string;
  endereco: string; cidade: string; estado: string; cep: string;
  produtos: string; quantidade: string; observacoes: string;
  data_prevista: string; motorista_id: string;
}
const empty: Form = {
  numero_pedido:"", cliente_nome:"", cliente_documento:"", cliente_telefone:"", cliente_email:"",
  endereco:"", cidade:"", estado:"", cep:"",
  produtos:"", quantidade:"", observacoes:"", data_prevista:"", motorista_id:"",
};

function NovaEntrega() {
  const router = useRouter();
  const { role, lojaId } = useAuth();
  const [form, setForm] = useState<Form>(empty);

  const { data: motoristas } = useQuery({
    queryKey: ["motoristas-ativos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("motoristas").select("*").eq("status", "ativo").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!lojaId) throw new Error("Loja não identificada. Solicite ao administrador.");
      const payload = {
        loja_id: lojaId,
        numero_pedido: form.numero_pedido,
        cliente_nome: form.cliente_nome,
        cliente_documento: form.cliente_documento || null,
        cliente_telefone: form.cliente_telefone || null,
        cliente_email: form.cliente_email || null,
        endereco: form.endereco,
        cidade: form.cidade || null,
        estado: form.estado || null,
        cep: form.cep || null,
        produtos: form.produtos || null,
        quantidade: form.quantidade ? Number(form.quantidade) : null,
        observacoes: form.observacoes || null,
        data_prevista: form.data_prevista || null,
        motorista_id: form.motorista_id || null,
        status: form.motorista_id ? "motorista_atribuido" as const : "pendente" as const,
      };
      const { data, error } = await supabase.from("entregas").insert(payload).select("id, protocolo").single();
      if (error) throw error;
      return data;
    },
    onSuccess: (d) => {
      toast.success(`Entrega criada — ${d.protocolo}`);
      router.navigate({ to: "/app/entregas/$id", params: { id: d.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (role !== "loja") {
    return <div className="text-muted-foreground">Apenas usuários com perfil de loja podem criar entregas.</div>;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Package className="w-6 h-6" /> Nova Entrega</h1>
        <p className="text-sm text-muted-foreground">Preencha os dados para gerar o protocolo digital</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-6">
        <section className="bg-card border rounded-xl p-5 shadow-sm">
          <h2 className="font-semibold mb-4 flex items-center gap-2"><Package className="w-4 h-4" /> Pedido</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Número do pedido *" value={form.numero_pedido} onChange={(v) => setForm({ ...form, numero_pedido: v })} required />
            <Field label="Data prevista" type="date" value={form.data_prevista} onChange={(v) => setForm({ ...form, data_prevista: v })} />
            <Field label="Produtos" value={form.produtos} onChange={(v) => setForm({ ...form, produtos: v })} className="md:col-span-2" />
            <Field label="Quantidade" type="number" value={form.quantidade} onChange={(v) => setForm({ ...form, quantidade: v })} />
            <Field label="Observações" value={form.observacoes} onChange={(v) => setForm({ ...form, observacoes: v })} />
          </div>
        </section>

        <section className="bg-card border rounded-xl p-5 shadow-sm">
          <h2 className="font-semibold mb-4 flex items-center gap-2"><User className="w-4 h-4" /> Destinatário</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Nome *" value={form.cliente_nome} onChange={(v) => setForm({ ...form, cliente_nome: v })} required />
            <Field label="CPF/CNPJ" value={form.cliente_documento} onChange={(v) => setForm({ ...form, cliente_documento: v })} />
            <Field label="Telefone" value={form.cliente_telefone} onChange={(v) => setForm({ ...form, cliente_telefone: v })} />
            <Field label="E-mail" type="email" value={form.cliente_email} onChange={(v) => setForm({ ...form, cliente_email: v })} />
            <Field label="Endereço completo *" value={form.endereco} onChange={(v) => setForm({ ...form, endereco: v })} required className="md:col-span-2" />
            <Field label="Cidade" value={form.cidade} onChange={(v) => setForm({ ...form, cidade: v })} />
            <Field label="UF" value={form.estado} onChange={(v) => setForm({ ...form, estado: v })} />
            <Field label="CEP" value={form.cep} onChange={(v) => setForm({ ...form, cep: v })} />
          </div>
        </section>

        <section className="bg-card border rounded-xl p-5 shadow-sm">
          <h2 className="font-semibold mb-4 flex items-center gap-2"><Truck className="w-4 h-4" /> Motorista responsável</h2>
          <p className="text-xs text-muted-foreground mb-3">Selecione manualmente o motorista responsável pela entrega.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(motoristas ?? []).map((m) => {
              const selected = form.motorista_id === m.id;
              return (
                <button
                  type="button" key={m.id}
                  onClick={() => setForm({ ...form, motorista_id: selected ? "" : m.id })}
                  className={`text-left p-3 rounded-lg border transition-all ${
                    selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "hover:border-primary/40"
                  }`}
                >
                  <div className="font-medium">{m.nome}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{m.veiculo} {m.placa && `• ${m.placa}`}</div>
                  <div className="text-xs mt-1 text-success-foreground">{m.tipo_veiculo}</div>
                </button>
              );
            })}
            {(motoristas ?? []).length === 0 && (
              <div className="text-sm text-muted-foreground col-span-full">Nenhum motorista ativo cadastrado.</div>
            )}
          </div>
        </section>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => router.history.back()} className="h-11 px-5 rounded-md border hover:bg-muted text-sm">Cancelar</button>
          <button disabled={create.isPending} type="submit" className="h-11 px-6 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary-hover flex items-center gap-2 disabled:opacity-60">
            {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Gerar Protocolo
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", required, className }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; className?: string;
}) {
  return (
    <div className={className}>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type={type} required={required} value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full h-10 px-3 rounded-md border bg-background focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </div>
  );
}
