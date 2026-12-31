import { useState } from "react";
import { Check, Copy, ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";
import {
  abrirConsultaNfe,
  copiarChaveNfe,
  formatarChaveNfe,
  limparChaveNfe,
  rotuloNotaFiscal,
  validarChaveNfe,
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
        Chave NF-e <span className="font-normal">(opcional — 44 dígitos do DANFE)</span>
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
        className={`mt-1 w-full min-w-0 h-10 px-3 rounded-[4px] border bg-card font-mono text-[13px] tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/60 ${
          mostrarErro ? "border-destructive" : "border-input"
        }`}
      />
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 text-xs">
        {mostrarErro ? (
          <span className="text-destructive" role="alert">{!validacao.ok && validacao.erro}</span>
        ) : rotulo ? (
          <span className="font-medium text-success">{rotulo} — chave válida</span>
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
 * Botões "Abrir NF" e "Copiar chave": a nota não é importada — a chave é
 * copiada e a consulta oficial do Portal Nacional da NF-e abre em nova
 * aba, onde a pessoa cola a chave e resolve a verificação do portal.
 */
export function BotoesNotaFiscal({ chave, compacto = false }: { chave: string; compacto?: boolean }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    if (await copiarChaveNfe(chave)) {
      setCopiado(true);
      toast.success("Chave NF-e copiada");
      setTimeout(() => setCopiado(false), 2500);
    } else {
      toast.error("Não foi possível copiar — selecione a chave e copie manualmente.");
    }
  }

  async function abrir() {
    const { abriu, copiou } = await abrirConsultaNfe(chave);
    if (abriu && copiou) {
      toast.success("Chave copiada — cole no portal oficial e resolva a verificação.");
    } else if (abriu) {
      toast.warning("Portal aberto. Copie a chave aqui e cole lá para consultar.");
    } else if (copiou) {
      toast.warning("Chave copiada, mas o navegador bloqueou a nova aba. Libere pop-ups ou use Copiar chave.");
    } else {
      toast.error("Não foi possível abrir o portal nem copiar a chave.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={abrir}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[4px] bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <ExternalLink className="h-4 w-4" /> Abrir NF
        </button>
        <button
          type="button"
          onClick={copiar}
          className="flex h-11 items-center justify-center gap-2 rounded-[4px] border border-input bg-card px-4 text-sm font-medium hover:bg-muted/60"
        >
          {copiado ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
          {copiado ? "Copiada" : "Copiar chave"}
        </button>
      </div>
      {!compacto && (
        <p className="mt-2 text-xs text-muted-foreground">
          Abre a consulta oficial do Portal Nacional da NF-e com a chave já copiada:
          é só colar lá e resolver a verificação de segurança.
        </p>
      )}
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
          <FileText className="h-4 w-4 text-bronze" /> {rotulo}
        </p>
      )}
      <p className="mt-1 break-all font-mono text-[13px] tabular-nums text-muted-foreground">
        {formatarChaveNfe(chave)}
      </p>
    </div>
  );
}
