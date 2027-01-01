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
import { dispararPushEntrega } from "@/lib/push-automatico";
import { EstadoErro } from "@/components/estado-erro";
import {
  apenasDigitos,
  mascaraCep,
  mascaraDocumento,
  mascaraMoeda,
  mascaraTelefone,
  validarFormularioEntrega,
  type ErrosFormularioEntrega,
} from "@/lib/formulario-entrega";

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
  const [erros, setErros] = useState<ErrosFormularioEntrega>({});
  const [cepLoading, setCepLoading] = useState(false);

  function atualizar<K extends keyof Form>(campo: K, valor: Form[K]) {
    setForm((atual) => ({ ...atual, [campo]: valor }));
    setErros((atual) => ({ ...atual, [campo]: undefined }));
  }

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
      const { data, error } = await supabase.from("motoristas").select("id, nome, telefone, email, cnh, cnh_categoria, cnh_validade, veiculo, placa, tipo_veiculo, capacidade_carga, status").eq("status", "ativo").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  async function buscarCep(cepRaw: string) {
    const cep = cepRaw.replace(/\D/g, "");
    if (cep.length !== 8) {
      setErros((atual) => ({ ...atual, cep: "CEP deve ter 8 dígitos." }));
      document.getElementById("nova-cep")?.focus();
      return;
    }
    setCepLoading(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (data.erro) {
        setErros((atual) => ({ ...atual, cep: "CEP não encontrado. Confira os números." }));
        return;
      }
      setForm((f) => ({
        ...f,
        cep: mascaraCep(cep),
        endereco: data.logradouro || f.endereco,
        bairro: data.bairro || f.bairro,
        cidade: data.localidade || f.cidade,
        estado: data.uf || f.estado,
      }));
      toast.success("Endereço preenchido");
    } catch {
      setErros((atual) => ({ ...atual, cep: "Não foi possível buscar o CEP agora. Preencha o endereço manualmente." }));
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
        cliente_documento: apenasDigitos(form.cliente_documento) || null,
        cliente_telefone: apenasDigitos(form.cliente_telefone) || null,
        cliente_email: form.cliente_email || null,
        endereco: enderecoCompleto || form.endereco,
        cidade: form.cidade || null,
        estado: form.estado || null,
        cep: apenasDigitos(form.cep) || null,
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
      // Push automático para o motorista atribuído. O evento já nasceu
      // no banco; se o disparo falhar, ele fica pendente para retry.
      const push = form.motorista_id ? await dispararPushEntrega(data.id) : null;
      return { ...data, push };
    },
    onSuccess: (d) => {
      toast.success(`Entrega criada. Pedido ${d.numero_pedido}, ${d.protocolo}`);
      if (d.push?.status === "sem_tokens") {
        toast.warning("Motorista ainda sem o app cadastrado. Ele verá a entrega ao abrir o app.");
      } else if (d.push && d.push.status !== "enviado" && d.push.status !== "parcial") {
        toast.warning("Entrega criada. O aviso ao motorista ficou pendente e será reenviado.");
      }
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
        <h1 className="mt-1 font-serif text-3xl font-medium leading-tight">Nova entrega</h1>
        <p className="text-sm text-muted-foreground">Preencha os dados para gerar o protocolo digital e acionar um motorista.</p>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const novosErros = validarFormularioEntrega(form);
          const chaveNfe = validarChaveNfe(form.chave_nfe);
          if (!chaveNfe.ok) toast.error(chaveNfe.erro);
          setErros(novosErros);
          const ordem: Array<keyof ErrosFormularioEntrega> = [
            "cliente_nome", "cliente_telefone", "cliente_documento", "cliente_email",
            "cep", "endereco", "estado", "numero_pedido", "data_prevista", "quantidade",
          ];
          const primeiro = ordem.find((campo) => novosErros[campo]);
          if (primeiro) {
            const id = `nova-${primeiro.replaceAll("_", "-")}`;
            const campo = document.getElementById(id);
            campo?.closest("details")?.setAttribute("open", "");
            campo?.focus();
            campo?.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
          }
          if (!chaveNfe.ok) {
            document.getElementById("chave-nfe")?.focus();
            return;
          }
          create.mutate();
        }}
        className="space-y-5"
      >
        {/* Cliente */}
        <section className="painel p-5">
          <div className="flex items-center gap-2 mb-4">
            <span aria-hidden="true" className="font-serif text-lg font-medium leading-none text-bronze">01</span><span aria-hidden="true" className="h-px w-6 bg-bronze/50" />
            <h2 className="font-semibold">Dados do cliente</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field id="nova-cliente-nome" label="Nome completo *" value={form.cliente_nome} onChange={(v) => atualizar("cliente_nome", v)} required error={erros.cliente_nome} autoComplete="name" className="md:col-span-2" />
            <details className="md:col-span-2 rounded-lg border bg-muted/20 p-3">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Documento e e-mail (opcionais)</summary>
              <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
            <Field id="nova-cliente-documento" label="CPF / CNPJ" value={form.cliente_documento} onChange={(v) => atualizar("cliente_documento", mascaraDocumento(v))} error={erros.cliente_documento} inputMode="numeric" />
            <Field id="nova-cliente-telefone" label="Telefone / WhatsApp" value={form.cliente_telefone} onChange={(v) => atualizar("cliente_telefone", mascaraTelefone(v))} error={erros.cliente_telefone} placeholder="(11) 99999-9999" inputMode="tel" autoComplete="tel" helper="Necessário para a loja enviar o link ao cliente" />
            <Field id="nova-cliente-email" label="E-mail" type="email" value={form.cliente_email} onChange={(v) => atualizar("cliente_email", v)} error={erros.cliente_email} autoComplete="email" />
              </div>
            </details>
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
              <label htmlFor="nova-cep" className="text-xs font-medium text-muted-foreground">CEP</label>
              <div className="mt-1 flex gap-2">
                <input
                  id="nova-cep"
                  value={form.cep}
                  onChange={(e) => atualizar("cep", mascaraCep(e.target.value))}
                  onBlur={(e) => e.target.value && buscarCep(e.target.value)}
                  placeholder="00000-000"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  aria-invalid={Boolean(erros.cep)}
                  aria-describedby={erros.cep ? "nova-cep-erro" : undefined}
                  className="campo h-control min-w-0 flex-1 px-3"
                />
                <button type="button" onClick={() => buscarCep(form.cep)} disabled={cepLoading}
                  className="flex h-control shrink-0 items-center gap-1 rounded-md border bg-card px-3 text-sm shadow-xs hover:bg-muted disabled:opacity-50">
                  {cepLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Buscar
                </button>
              </div>
              {erros.cep && <p id="nova-cep-erro" className="mt-1 text-xs font-medium text-destructive" role="alert">{erros.cep}</p>}
            </div>
            <Field id="nova-endereco" label="Logradouro *" value={form.endereco} onChange={(v) => atualizar("endereco", v)} required error={erros.endereco} autoComplete="street-address" className="md:col-span-3 min-w-0" />
            <Field id="nova-numero" label="Número" value={form.numero} onChange={(v) => atualizar("numero", v)} className="md:col-span-1" />
            <Field id="nova-complemento" label="Complemento" value={form.complemento} onChange={(v) => atualizar("complemento", v)} className="md:col-span-2" />
            <Field id="nova-bairro" label="Bairro" value={form.bairro} onChange={(v) => atualizar("bairro", v)} className="md:col-span-3" />
            <Field id="nova-cidade" label="Cidade" value={form.cidade} onChange={(v) => atualizar("cidade", v)} autoComplete="address-level2" className="md:col-span-4" />
            <Field id="nova-estado" label="UF" value={form.estado} onChange={(v) => atualizar("estado", v.toUpperCase().replace(/[^A-Z]/g, "").slice(0,2))} error={erros.estado} autoComplete="address-level1" className="md:col-span-2" />
          </div>
        </section>

        {/* Pedido */}
        <section className="painel p-5">
          <div className="flex items-center gap-2 mb-4">
            <span aria-hidden="true" className="font-serif text-lg font-medium leading-none text-bronze">03</span><span aria-hidden="true" className="h-px w-6 bg-bronze/50" />
            <h2 className="font-semibold">Pedido e observações</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field id="nova-numero-pedido" label="Nº do pedido (opcional)" value={form.numero_pedido} onChange={(v) => atualizar("numero_pedido", apenasDigitos(v))} error={erros.numero_pedido} placeholder="Automático" inputMode="numeric" helper="Se deixar vazio, o sistema gera o próximo número automaticamente" />
            <Field id="nova-data-prevista" label="Data prevista" type="date" value={form.data_prevista} onChange={(v) => atualizar("data_prevista", v)} error={erros.data_prevista} />
            <Field id="nova-produtos" label="Produtos" value={form.produtos} onChange={(v) => atualizar("produtos", v)} className="md:col-span-2" />
            <details className="md:col-span-2 rounded-lg border bg-muted/20 p-3">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Quantidade, valor, observações e NF-e (opcionais)</summary>
              <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
            <Field id="nova-quantidade" label="Quantidade" type="number" value={form.quantidade} onChange={(v) => atualizar("quantidade", v)} error={erros.quantidade} inputMode="numeric" />
            <Field id="nova-valor" label="Valor total (R$)" value={form.valor} onChange={(v) => atualizar("valor", mascaraMoeda(v))} placeholder="0,00" inputMode="numeric" />
            <Field id="nova-observacoes" label="Observações" value={form.observacoes} onChange={(v) => atualizar("observacoes", v)} className="md:col-span-2" />
            <div className="md:col-span-2">
              <CampoChaveNfe value={form.chave_nfe} onChange={(v) => atualizar("chave_nfe", v)} />
            </div>
              </div>
            </details>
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
                  aria-pressed={selected}
                  onClick={() => atualizar("motorista_id", selected ? "" : m.id)}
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
            className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-md bg-primary px-3 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 sm:px-8 lg:flex-none">
            {create.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <IconEnviar className="w-5 h-5" />}
            <span className="truncate">Criar Entrega e Chamar Motorista</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ id, label, value, onChange, type = "text", required, className, placeholder, helper, error, inputMode, autoComplete }: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  className?: string;
  placeholder?: string;
  helper?: string;
  error?: string;
  inputMode?: "numeric" | "tel";
  autoComplete?: string;
}) {
  const descricaoId = error ? `${id}-erro` : helper ? `${id}-ajuda` : undefined;
  return (
    <div className={`min-w-0 ${className ?? ""}`}>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        id={id}
        type={type}
        required={required}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        inputMode={inputMode}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={descricaoId}
        className="campo mt-1 h-control w-full min-w-0 px-3"
      />
      {error ? (
        <p id={`${id}-erro`} className="mt-1 text-xs font-medium text-destructive" role="alert">{error}</p>
      ) : helper && (
        <p id={`${id}-ajuda`} className="mt-1 text-xs text-muted-foreground">{helper}</p>
      )}
    </div>
  );
}
