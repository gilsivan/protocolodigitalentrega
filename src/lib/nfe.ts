/**
 * Chave de acesso da NF-e (44 dígitos): validação, formatação e consulta.
 *
 * A nota NÃO é importada para o PDE: guardamos só a chave informada pela
 * loja. "Abrir NF" copia a chave e abre a busca pela chave do Meu Danfe
 * (DANFE/XML da NF-e modelo 55, sem certificado), onde a pessoa cola a
 * chave, consulta e confirma o captcha. A consulta oficial do Portal
 * Nacional fica como caminho secundário (situação/eventos, nota antiga).
 * A chave nunca vai na URL: copiar/colar basta.
 */

/** Busca de NF-e pela chave no Meu Danfe (destino principal do "Abrir NF"). */
export const URL_MEUDANFE = "https://meudanfe.com.br/buscar-nfe-pela-chave";

/** Consulta completa oficial do Portal Nacional da NF-e (secundária). */
export const URL_CONSULTA_OFICIAL_NFE =
  "https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=completa&tipoConteudo=XbSeqxE8pl8=";

/** Remove espaços, pontos e qualquer caractere que não seja dígito. */
export function limparChaveNfe(valor: string): string {
  return valor.replace(/\D/g, "");
}

/** Dígito verificador da chave NF-e: módulo 11, pesos de 2 a 9 da direita p/ esquerda. */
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
      erro: `A chave da NF-e tem 44 dígitos, mas foram informados ${chave.length}. Confira a chave no DANFE e tente de novo.`,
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

/** "3526 1234 ...": grupos de 4, como impresso no DANFE. */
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

export type DestinoConsultaNfe = "meudanfe" | "oficial";

/**
 * Copia a chave e abre a consulta em nova aba: Meu Danfe por padrão
 * (DANFE/XML), Portal Nacional no destino "oficial". A aba abre primeiro
 * (síncrono, sem cair no bloqueador de pop-up); a cópia acontece em
 * seguida. A chave não vai na URL. Retorna o que conseguiu fazer.
 */
export async function abrirConsultaNfe(
  chave: string,
  destino: DestinoConsultaNfe = "meudanfe",
): Promise<{ abriu: boolean; copiou: boolean }> {
  const url = destino === "oficial" ? URL_CONSULTA_OFICIAL_NFE : URL_MEUDANFE;
  const aba = window.open(url, "_blank", "noopener,noreferrer");
  const copiou = await copiarChaveNfe(chave);
  return { abriu: aba != null, copiou };
}
