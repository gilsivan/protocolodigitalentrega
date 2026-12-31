import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface EmpresaPublica {
  razao_social?: string | null;
  nome_fantasia?: string | null;
  cnpj?: string | null;
  endereco?: string | null;
  email_contato?: string | null;
  telefone?: string | null;
  encarregado_nome?: string | null;
  encarregado_email?: string | null;
}

export function useEmpresaPublica() {
  return useQuery({
    queryKey: ["empresa-publica"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<EmpresaPublica> => {
      const { data, error } = await supabase.rpc("get_empresa_publica");
      if (error) return {};
      return (data as EmpresaPublica | null) ?? {};
    },
  });
}

export function nomeEmpresa(e: EmpresaPublica | undefined): string | null {
  return e?.razao_social?.trim() || e?.nome_fantasia?.trim() || null;
}

export function formatarCnpj(v: string | null | undefined): string | null {
  const d = (v ?? "").replace(/\D/g, "");
  if (d.length !== 14) return null;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** CNPJ: 14 digitos com digitos verificadores modulo 11. */
export function cnpjValido(v: string): boolean {
  const d = v.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (base: string, pesos: number[]) => {
    const soma = pesos.reduce((acc, p, i) => acc + Number(base[i]) * p, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = calc(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calc(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === Number(d[12]) && d2 === Number(d[13]);
}
