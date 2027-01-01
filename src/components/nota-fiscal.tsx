import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { IconDocumento } from "@/components/icones";
import { toast } from "sonner";
import {
  abrirConsultaNfe,
  copiarChaveNfe,
  dadosChaveNfe,
  formatarChaveNfe,
  limparChaveNfe,
  rotuloNotaFiscal,
  validarChaveNfe,
  type DestinoConsultaNfe,
} from "@/lib/nfe";

/**
 * Campo "Chave NF-e" (opcional) para a loja informar na criação ou
 * corrigir no detalhe. Aceita colar com espaços/pontos; mostra contador
 * de dígitos, erro de validação e o número/série extraídos da chave.
 */
export function CampoChaveNfe({
  value,
  onChange,
  id = "chave-nfe",
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  const digitos = limparChaveNfe(value);
  const validacao = validarChaveNfe(value);
  const rotulo = validacao.ok && validacao.chave ? rotuloNotaFiscal(validacao.chave) : null;
  const mostrarErro = digitos.length > 0 && !validacao.ok;

  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        Chave NF-e <span className="font-normal">(opcional, 44 dígitos do DANFE)</span>
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const v = validarChaveNfe(value);
          if (v.ok && v.chave) onChange(formatarChaveNfe(v.chave));
        }}
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000"
        aria-invalid={mostrarErro}
        className={`mt-1 w-full min-w-0 h-10 px-3 rounded-md border bg-card texto-copiavel font-mono text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/60 ${
          mostrarErro ? "border-destructive" : "border-input"
        }`}
      />
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 text-xs">
        {mostrarErro ? (
          <span className="text-destructive" role="alert">{!validacao.ok && validacao.erro}</span>
        ) : rotulo ? (
          <span className="font-medium text-success">{rotulo}: chave válida</span>
        ) : (
          <span className="text-muted-foreground">
            Cole a chave como estiver no DANFE, com ou sem espaços. Sem nota, deixe em branco.
          </span>
        )}
        {digitos.length > 0 && (
          <span className="tabular-nums text-muted-foreground">{digitos.length}/44</span>
        )}
      </div>
    </div>
  );
}

/**
 * Botões "Abrir NF" e "Copiar chave": a nota não é importada: a chave é
 * copiada e a busca pela chave do Meu Danfe abre em nova aba (DANFE/XML
 * da NF-e modelo 55), onde a pessoa cola a chave, consulta e confirma o
 * captcha. A consulta oficial (SEFAZ) fica como link secundário discreto.
 */
export function BotoesNotaFiscal({ chave, compacto = false }: { chave: string; compacto?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const ehNfce = dadosChaveNfe(chave)?.modelo === "65";

  async function copiar() {
    if (await copiarChaveNfe(chave)) {
      setCopiado(true);
      toast.success("Chave NF-e copiada");
      setTimeout(() => setCopiado(false), 2500);
    } else {
      toast.error("Não foi possível copiar. Selecione a chave e copie manualmente.");
    }
  }

  async function abrir(destino: DestinoConsultaNfe) {
    const { abriu, copiou } = await abrirConsultaNfe(chave, destino);
    const onde =
      destino === "oficial"
        ? "Cole no portal oficial e resolva a verificação"
        : "Cole no Meu Danfe, clique em Consultar e confirme o captcha";
    if (abriu && copiou) {
      toast.success(`Chave copiada. ${onde}`);
    } else if (abriu) {
      toast.warning("Consulta aberta. Copie a chave aqui e cole lá para consultar.");
    } else if (copiou) {
      toast.warning("Chave copiada, mas o navegador bloqueou a nova aba. Libere pop-ups ou use Copiar chave.");
    } else {
      toast.error("Não foi possível abrir a consulta nem copiar a chave.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => abrir("meudanfe")}
          className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <ExternalLink className="h-4 w-4" /> Abrir NF
        </button>
        <button
          type="button"
          onClick={copiar}
          className="flex h-11 items-center justify-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-medium hover:bg-muted/60"
        >
          {copiado ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
          {copiado ? "Copiada" : "Copiar chave"}
        </button>
      </div>
      {!compacto && (
        <p className="mt-2 text-xs text-muted-foreground">
          {ehNfce
            ? "Esta chave é de NFC-e (modelo 65): a busca pela chave no Meu Danfe é para NF-e modelo 55. Para esta nota, use a consulta oficial da SEFAZ abaixo."
            : "Abre o Meu Danfe com a chave já copiada para baixar o DANFE/XML: é só colar lá, consultar e confirmar o captcha."}
        </p>
      )}
      <button
        type="button"
        onClick={() => abrir("oficial")}
        className="mt-2 text-xs font-medium text-muted-foreground underline decoration-bronze underline-offset-4 hover:text-foreground"
      >
        Consulta oficial (SEFAZ)
      </button>
    </div>
  );
}

/** Chave formatada + número/série, para exibição no detalhe e no link do cliente. */
export function ResumoNotaFiscal({ chave }: { chave: string }) {
  const rotulo = rotuloNotaFiscal(chave);
  return (
    <div>
      {rotulo && (
        <p className="flex items-center gap-2 text-sm font-medium">
          <IconDocumento className="h-4 w-4 text-bronze" /> {rotulo}
        </p>
      )}
      <p className="mt-1 break-all texto-copiavel font-mono text-sm tabular-nums text-muted-foreground">
        {formatarChaveNfe(chave)}
      </p>
    </div>
  );
}
