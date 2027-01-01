import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Search } from "lucide-react";
import { IconEnviar } from "@/components/icones";
import { toast } from "sonner";
import { CampoChaveNfe } from "@/components/nota-fiscal";
import { validarChaveNfe } from "@/lib/nfe";
import { EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/app/entregas/nova")({
  component: NovaEntrega,
});

interface Form {
  numero_pedido: string; cliente_nome: string; cliente_documento: string;
  cliente_telefone: string; cliente_email: string;
  endereco: string; numero: string; complemento: string; bairro: string;
  cidade: string; estado: string; cep: string;
  produtos: string; quantidade: string; valor: string; observacoes: string; chave_nfe: string;
  data_prevista: string; motorista_id: string;
}
const empty: Form = {
  numero_pedido:"", cliente_nome:"", cliente_documento:"", cliente_telefone:"", cliente_email:"",
  endereco:"", numero:"", complemento:"", bairro:"",
  cidade:"", estado:"", cep:"",
  produtos:"", quantidade:"", valor:"", observacoes:"", chave_nfe:"", data_prevista:"", motorista_id:"",
};

function NovaEntrega() {
  const router = useRouter();
  const { role, lojaId, loading: authLoading } = useAuth();
  const [form, setForm] = useState<Form>(empty);
  const [cepLoading, setCepLoading] = useState(false);

  const {
    data: motoristas,
    isLoading: motoristasLoading,
    isError: erroMotoristas,
    isFetching: buscandoMotoristas,
    refetch: recarregarMotoristas,
  } = useQuery({
    queryKey: ["motoristas-ativos"],
    enabled: role === "loja",
    queryFn: async () => {
      const { data, error } = await supabase.from("motoristas").select("*").eq("status", "ativo").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  async function buscarCep(cepRaw: string) {
    const cep = cepRaw.replace(/\D/g, "");
    if (cep.length !== 8) { toast.error("CEP inválido"); return; }
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (data.erro) { toast.error("CEP não encontrado"); return; }
      setForm((f) => ({
        ...f,
        cep,
        endereco: data.logradouro || f.endereco,
        bairro: data.bairro || f.bairro,
        cidade: data.localidade || f.cidade,
        estado: data.uf || f.estado,
      }));
      toast.success("Endereço preenchido");
    } catch {
      toast.error("Falha ao buscar CEP");
    } finally {
      setCepLoading(false);
    }
  }

  const create = useMutation({
    mutationFn: async () => {
      if (!lojaId) throw new Error("Loja não identificada. Solicite ao administrador.");
      const chaveNfe = validarChaveNfe(form.chave_nfe);
      if (!chaveNfe.ok) throw new Error(chaveNfe.erro);
      const enderecoCompleto = [form.endereco, form.numero, form.complemento, form.bairro].filter(Boolean).join(", ");
      const pedidoInformado = String(form.numero_pedido ?? "").trim();
      if (pedidoInformado && !/^\d+$/.test(pedidoInformado.replace(/[\s.]/g, ""))) {
        throw new Error("Número do pedido deve conter só números. Ou deixe vazio para gerar automaticamente.");
      }
      const payload = {
        loja_id: lojaId,
        // Vazio = automático: o banco gera o próximo número da loja.
        ...(pedidoInformado ? { numero_pedido: pedidoInformado.replace(/[\s.]/g, "") } : {}),
        cliente_nome: form.cliente_nome,
        cliente_documento: form.cliente_documento || null,
        cliente_telefone: form.cliente_telefone || null,
        cliente_email: form.cliente_email || null,
        endereco: enderecoCompleto || form.endereco,
        cidade: form.cidade || null,
        estado: form.estado || null,
        cep: form.cep || null,
        produtos: form.produtos || null,
        quantidade: form.quantidade ? Number(form.quantidade) : null,
        observacoes: [form.valor ? `Valor: R$ ${form.valor}` : "", form.observacoes].filter(Boolean).join(" | ") || null,
        
        ...(chaveNfe.chave ? { chave_nfe: chaveNfe.chave } : {}),
        data_prevista: form.data_prevista || null,
        motorista_id: form.motorista_id || null,
        status: form.motorista_id ? "motorista_atribuido" as const : "pendente" as const,
      };
      const { data, error } = await supabase.from("entregas").insert(payload).select("id, protocolo, numero_pedido").single();
      if (error) throw error;
      return data;
    },
    onSuccess: (d) => {
      toast.success(`Entrega criada. Pedido ${d.numero_pedido}, ${d.protocolo}`);
      router.navigate({ to: "/app/entregas/$id", params: { id: d.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (authLoading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (role !== "loja") {
    return <div className="text-muted-foreground">Apenas usuários com perfil de loja podem criar entregas.</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-8">
      <div>
        <p className="micro-label">Registro operacional</p>
        <h1 className="mt-1 font-serif text-[30px] font-medium leading-tight">Nova entrega</h1>
        <p className="text-sm text-muted-foreground">Preencha os dados para gerar o protocolo digital e acionar um motorista.</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-5">
        {/* Cliente */}
        <section className="painel p-5">
          <div className="flex items-center gap-2 mb-4">
            <span aria-hidden="true" className="font-serif text-lg font-medium leading-none text-bronze">01</span><span aria-hidden="true" className="h-px w-6 bg-bronze/50" />
            <h2 className="font-semibold">Dados do cliente</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Nome completo *" value={form.cliente_nome} onChange={(v) => setForm({ ...form, cliente_nome: v })} required className="md:col-span-2" />
            <Field label="CPF / CNPJ" value={form.cliente_documento} onChange={(v) => setForm({ ...form, cliente_documento: v })} />
            <Field label="Telefone / WhatsApp" value={form.cliente_telefone} onChange={(v) => setForm({ ...form, cliente_telefone: v })} placeholder="(11) 99999-9999" />
            <Field label="E-mail" type="email" value={form.cliente_email} onChange={(v) => setForm({ ...form, cliente_email: v })} className="md:col-span-2" />
          </div>
        </section>

        {/* Endereço */}
        <section className="painel p-5">
          <div className="flex items-center gap-2 mb-4">
            <span aria-hidden="true" className="font-serif text-lg font-medium leading-none text-bronze">02</span><span aria-hidden="true" className="h-px w-6 bg-bronze/50" />
            <h2 className="font-semibold">Endereço de entrega</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
            <div className="md:col-span-3 min-w-0">
              <label className="text-xs font-medium text-muted-foreground">CEP</label>
              <div className="mt-1 flex gap-2">
                <input
                  value={form.cep}
                  onChange={(e) => setForm({ ...form, cep: e.target.value })}
                  onBlur={(e) => e.target.value && buscarCep(e.target.value)}
                  placeholder="00000-000"
                  className="flex-1 min-w-0 h-10 px-3 campo"
                />
                <button type="button" onClick={() => buscarCep(form.cep)} disabled={cepLoading}
                  className="h-10 px-3 shrink-0 rounded-[10px] border bg-card shadow-xs hover:bg-muted flex items-center gap-1 text-sm disabled:opacity-50">
                  {cepLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Buscar
                </button>
              </div>
            </div>
            <Field label="Logradouro *" value={form.endereco} onChange={(v) => setForm({ ...form, endereco: v })} required className="md:col-span-3 min-w-0" />
            <Field label="Número" value={form.numero} onChange={(v) => setForm({ ...form, numero: v })} className="md:col-span-1" />
            <Field label="Complemento" value={form.complemento} onChange={(v) => setForm({ ...form, complemento: v })} className="md:col-span-2" />
            <Field label="Bairro" value={form.bairro} onChange={(v) => setForm({ ...form, bairro: v })} className="md:col-span-3" />
            <Field label="Cidade" value={form.cidade} onChange={(v) => setForm({ ...form, cidade: v })} className="md:col-span-4" />
            <Field label="UF" value={form.estado} onChange={(v) => setForm({ ...form, estado: v.toUpperCase().slice(0,2) })} className="md:col-span-2" />
          </div>
        </section>

        {/* Pedido */}
        <section className="painel p-5">
          <div className="flex items-center gap-2 mb-4">
            <span aria-hidden="true" className="font-serif text-lg font-medium leading-none text-bronze">03</span><span aria-hidden="true" className="h-px w-6 bg-bronze/50" />
            <h2 className="font-semibold">Pedido e observações</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Nº do pedido (opcional)" value={form.numero_pedido} onChange={(v) => setForm({ ...form, numero_pedido: v })} placeholder="Automático" inputMode="numeric" helper="Se deixar vazio, o sistema gera o próximo número automaticamente" />
            <Field label="Data prevista" type="date" value={form.data_prevista} onChange={(v) => setForm({ ...form, data_prevista: v })} />
            <Field label="Produtos" value={form.produtos} onChange={(v) => setForm({ ...form, produtos: v })} className="md:col-span-2" />
            <Field label="Quantidade" type="number" value={form.quantidade} onChange={(v) => setForm({ ...form, quantidade: v })} />
            <Field label="Valor total (R$)" value={form.valor} onChange={(v) => setForm({ ...form, valor: v })} placeholder="0,00" />
            <Field label="Observações" value={form.observacoes} onChange={(v) => setForm({ ...form, observacoes: v })} className="md:col-span-2" />
            <div className="md:col-span-2">
              <CampoChaveNfe value={form.chave_nfe} onChange={(v) => setForm({ ...form, chave_nfe: v })} />
            </div>
          </div>
        </section>

        {/* Motorista */}
        <section className="painel p-5">
          <div className="flex items-center gap-2 mb-4">
            <span aria-hidden="true" className="font-serif text-lg font-medium leading-none text-bronze">04</span><span aria-hidden="true" className="h-px w-6 bg-bronze/50" />
            <h2 className="font-semibold">Motorista responsável</h2>
            <span className="text-xs text-muted-foreground ml-auto">Opcional</span>
          </div>
          {erroMotoristas && !motoristas ? (
            <EstadoErro
              compacto
              titulo="Não foi possível carregar os motoristas"
              descricao="Isso não significa que não há motorista ativo. Você pode criar a entrega sem atribuir agora ou tentar carregar a lista de novo."
              onTentarNovamente={() => void recarregarMotoristas()}
              tentando={buscandoMotoristas}
            />
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(motoristas ?? []).map((m) => {
              const selected = form.motorista_id === m.id;
              return (
                <button
                  type="button" key={m.id}
                  onClick={() => setForm({ ...form, motorista_id: selected ? "" : m.id })}
                  className={`min-w-0 text-left p-3 rounded-lg border transition-all ${
                    selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "hover:border-primary/40"
                  }`}
                >
                  <div className="truncate font-medium">{m.nome}</div>
                  <div className="mt-0.5 truncate text-xs text-muted-foreground">{m.veiculo} {m.placa && `• ${m.placa}`}</div>
                  <div className="text-xs mt-1 text-muted-foreground">{m.tipo_veiculo}</div>
                </button>
              );
            })}
            {motoristasLoading && <div className="text-sm text-muted-foreground col-span-full">Carregando motoristas...</div>}
            {!motoristasLoading && (motoristas ?? []).length === 0 && (
              <div className="text-sm text-muted-foreground col-span-full">Nenhum motorista ativo cadastrado.</div>
            )}
          </div>
          )}
        </section>

        {/* Sticky action bar */}
        <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:mx-0 lg:rounded-md lg:border lg:pb-4">
          <button type="button" onClick={() => router.history.back()} className="h-12 shrink-0 campo px-3 text-sm font-medium hover:bg-muted/60 sm:px-5">
            Cancelar
          </button>
          <button disabled={create.isPending} type="submit"
            className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-[10px] bg-primary px-3 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 sm:px-8 lg:flex-none">
            {create.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <IconEnviar className="w-5 h-5" />}
            <span className="truncate">Criar Entrega e Chamar Motorista</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", required, className, placeholder, helper, inputMode }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; className?: string; placeholder?: string; helper?: string; inputMode?: "numeric";
}) {
  return (
    <div className={`min-w-0 ${className ?? ""}`}>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type={type} required={required} value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} inputMode={inputMode}
        className="mt-1 w-full min-w-0 h-10 px-3 campo"
      />
      {helper && <p className="mt-1 text-xs text-muted-foreground">{helper}</p>}
    </div>
  );
}
