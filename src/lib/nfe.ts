/**
 * Chave de acesso da NF-e (44 dígitos) — validação, formatação e consulta.
 *
 * A nota NÃO é importada para o PDE: guardamos só a chave informada pela
 * loja. "Abrir NF" copia a chave e abre a consulta oficial do Portal
 * Nacional da NF-e (Receita/SEFAZ), onde a pessoa cola a chave e resolve
 * a verificação de segurança do portal.
 */

/** Consulta completa oficial do Portal Nacional da NF-e. */
export const URL_CONSULTA_NFE =
  "https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=completa&tipoConteudo=XbSeqxE8pl8=";

/** Remove espaços, pontos e qualquer caractere que não seja dígito. */
export function limparChaveNfe(valor: string): string {
  return valor.replace(/\D/g, "");
}

/** Dígito verificador da chave NF-e: módulo 11, pesos 2–9 da direita p/ esquerda. */
function digitoVerificadorOk(chave: string): boolean {
  let soma = 0;
  let peso = 2;
  for (let i = 42; i >= 0; i--) {
    soma += Number(chave[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  let dv = 11 - (soma % 11);
  if (dv >= 10) dv = 0;
  return dv === Number(chave[43]);
}

export type ValidacaoChaveNfe =
  | { ok: true; chave: string | null }
  | { ok: false; erro: string };

/**
 * Valida a chave digitada/colada. Campo opcional: vazio é válido e
 * retorna chave null. Aceita colar com espaços/pontos (grupos de 4).
 */
export function validarChaveNfe(valor: string): ValidacaoChaveNfe {
  const chave = limparChaveNfe(valor);
  if (!chave) return { ok: true, chave: null };
  if (chave.length !== 44) {
    return {
      ok: false,
      erro: `A chave da NF-e tem 44 dígitos — foram informados ${chave.length}. Confira a chave no DANFE e tente de novo.`,
    };
  }
  if (!digitoVerificadorOk(chave)) {
    return {
      ok: false,
      erro: "Chave NF-e inválida: o dígito verificador não confere. Verifique se algum número foi digitado errado.",
    };
  }
  return { ok: true, chave };
}

/** "3526 1234 ..." — grupos de 4, como impresso no DANFE. */
export function formatarChaveNfe(chave: string): string {
  return limparChaveNfe(chave).replace(/(\d{4})(?=\d)/g, "$1 ");
}

export interface DadosChaveNfe {
  modelo: string;
  serie: number;
  numero: number;
}

/** Modelo, série e número da nota extraídos da própria chave. */
export function dadosChaveNfe(chave: string): DadosChaveNfe | null {
  const c = limparChaveNfe(chave);
  if (c.length !== 44) return null;
  return {
    modelo: c.slice(20, 22),
    serie: Number(c.slice(22, 25)),
    numero: Number(c.slice(25, 34)),
  };
}

/** "NF-e nº 123 · série 1" a partir da chave, quando der para extrair. */
export function rotuloNotaFiscal(chave: string): string | null {
  const d = dadosChaveNfe(chave);
  if (!d) return null;
  const tipo = d.modelo === "65" ? "NFC-e" : "NF-e";
  return `${tipo} nº ${d.numero.toLocaleString("pt-BR")} · série ${d.serie}`;
}

export async function copiarChaveNfe(chave: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(limparChaveNfe(chave));
    return true;
  } catch {
    return false;
  }
}

/**
 * Copia a chave e abre a consulta oficial em nova aba.
 * A aba abre primeiro (síncrono, sem cair no bloqueador de pop-up);
 * a cópia acontece em seguida. Retorna o que conseguiu fazer.
 */
export async function abrirConsultaNfe(
  chave: string,
): Promise<{ abriu: boolean; copiou: boolean }> {
  const aba = window.open(URL_CONSULTA_NFE, "_blank", "noopener,noreferrer");
  const copiou = await copiarChaveNfe(chave);
  return { abriu: aba != null, copiou };
}
