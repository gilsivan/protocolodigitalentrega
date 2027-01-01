import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { cnpjValido, formatarCnpj, type EmpresaPublica } from "@/lib/empresa";
import { EstadoErro } from "@/components/estado-erro";

export const Route = createFileRoute("/app/configuracoes")({
  component: ConfiguracoesPage,
});

type Form = Required<{ [K in keyof EmpresaPublica]: string }>;
const vazio: Form = {
  razao_social: "", nome_fantasia: "", cnpj: "", endereco: "",
  email_contato: "", telefone: "", encarregado_nome: "", encarregado_email: "",
};

function ConfiguracoesPage() {
  const { role, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(vazio);
  const [carregado, setCarregado] = useState(false);

  useEffect(() => {
    if (!loading && role !== "admin") router.navigate({ to: "/app", replace: true });
  }, [loading, role, router]);

  const {
    data,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["empresa-config"],
    enabled: role === "admin",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("empresa_config")
        .select("razao_social, nome_fantasia, cnpj, endereco, email_contato, telefone, encarregado_nome, encarregado_email")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return (data as EmpresaPublica | null) ?? {};
    },
  });

  useEffect(() => {
    if (data && !carregado) {
      setForm({
        razao_social: data.razao_social ?? "",
        nome_fantasia: data.nome_fantasia ?? "",
        cnpj: formatarCnpj(data.cnpj) ?? "",
        endereco: data.endereco ?? "",
        email_contato: data.email_contato ?? "",
        telefone: data.telefone ?? "",
        encarregado_nome: data.encarregado_nome ?? "",
        encarregado_email: data.encarregado_email ?? "",
      });
      setCarregado(true);
    }
  }, [data, carregado]);

  const salvar = useMutation({
    mutationFn: async () => {
      const cnpjDigitos = form.cnpj.replace(/\D/g, "");
      if (cnpjDigitos && !cnpjValido(cnpjDigitos)) throw new Error("CNPJ inválido. Confira os números.");
      for (const [rotulo, email] of [["E-mail de contato", form.email_contato], ["E-mail do encarregado", form.encarregado_email]] as const) {
        if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error(`${rotulo} inválido.`);
      }
      const limpo = (v: string) => v.trim() || null;
      const { error } = await supabase.from("empresa_config").upsert({
        id: true,
        razao_social: limpo(form.razao_social),
        nome_fantasia: limpo(form.nome_fantasia),
        cnpj: cnpjDigitos || null,
        endereco: limpo(form.endereco),
        email_contato: limpo(form.email_contato),
        telefone: limpo(form.telefone),
        encarregado_nome: limpo(form.encarregado_nome),
        encarregado_email: limpo(form.encarregado_email),
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Dados da empresa salvos.");
      qc.invalidateQueries({ queryKey: ["empresa-config"] });
      qc.invalidateQueries({ queryKey: ["empresa-publica"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });

  if (loading || role !== "admin") return null;

  const campo = (rotulo: string, chave: keyof Form, props: Record<string, string> = {}) => (
    <div>
      <label htmlFor={`empresa-${chave}`} className="micro-label">{rotulo}</label>
      <input
        id={`empresa-${chave}`}
        value={form[chave]}
        onChange={(e) => setForm((f) => ({ ...f, [chave]: e.target.value }))}
        className="campo mt-1.5 h-11 w-full px-3"
        {...props}
      />
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <p className="micro-label">Administração</p>
        <h1 className="mt-1 font-serif text-3xl font-medium">Configurações da empresa</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Estes dados aparecem nos Termos de uso, na página de Privacidade e LGPD e no cabeçalho do comprovante de entrega. Campo vazio não aparece. Só o administrador altera.
        </p>
      </header>

      {isError && !data ? (
        <EstadoErro
          titulo="Não foi possível carregar os dados da empresa"
          descricao="O formulário foi bloqueado para você não salvar campos vazios por cima dos dados reais."
          onTentarNovamente={() => void refetch()}
          tentando={isFetching}
        />
      ) : (
      <form
        className="painel space-y-6 p-5 md:p-6"
        onSubmit={(e) => { e.preventDefault(); salvar.mutate(); }}
      >
        <fieldset className="space-y-4" disabled={isLoading || salvar.isPending}>
          <legend className="font-serif text-xl font-medium">Empresa responsável pela operação</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {campo("Razão social", "razao_social", { placeholder: "Nome jurídico da empresa", autoComplete: "organization" })}
            {campo("Nome fantasia", "nome_fantasia", { placeholder: "Nome usado no dia a dia" })}
            {campo("CNPJ", "cnpj", { placeholder: "00.000.000/0000-00", inputMode: "numeric" })}
            {campo("Telefone", "telefone", { placeholder: "(11) 99999-9999", inputMode: "tel", autoComplete: "tel" })}
            <div className="sm:col-span-2">{campo("Endereço", "endereco", { placeholder: "Rua, número, bairro, cidade/UF, CEP", autoComplete: "street-address" })}</div>
            {campo("E-mail de contato", "email_contato", { placeholder: "contato@empresa.com.br", type: "email", autoComplete: "email" })}
          </div>
        </fieldset>

        <fieldset className="space-y-4 border-t pt-5" disabled={isLoading || salvar.isPending}>
          <legend className="font-serif text-xl font-medium">Encarregado de dados (DPO)</legend>
          <p className="text-sm text-muted-foreground">Pessoa indicada para assuntos de privacidade e LGPD, conforme o artigo 41 da lei.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {campo("Nome do encarregado", "encarregado_nome", { placeholder: "Nome completo" })}
            {campo("E-mail do encarregado", "encarregado_email", { placeholder: "privacidade@empresa.com.br", type: "email" })}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={isLoading || salvar.isPending}
          className="flex h-11 items-center justify-center gap-2 rounded-[11px] bg-primary px-6 font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
        >
          {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {salvar.isPending ? "Salvando..." : "Salvar dados da empresa"}
        </button>
      </form>
      )}
    </div>
  );
}
