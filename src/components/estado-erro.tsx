import { IconAlerta } from "@/components/icones";

export function EstadoErro({
  titulo = "Não foi possível carregar os dados",
  descricao = "A consulta falhou. Nenhum indicador foi calculado a partir de dados incompletos.",
  onTentarNovamente,
  tentando = false,
  compacto = false,
}: {
  titulo?: string;
  descricao?: string;
  onTentarNovamente?: () => void;
  tentando?: boolean;
  compacto?: boolean;
}) {
  return (
    <section
      role="alert"
      className={`painel border-l-4 border-l-destructive ${compacto ? "px-4 py-3" : "p-5"}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <IconAlerta className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{titulo}</h2>
            <p className="texto-copiavel mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{descricao}</p>
          </div>
        </div>
        {onTentarNovamente && (
          <button
            type="button"
            onClick={onTentarNovamente}
            disabled={tentando}
            className="flex min-h-11 shrink-0 items-center justify-center rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-muted/60 disabled:opacity-60"
          >
            {tentando ? "Tentando..." : "Tentar de novo"}
          </button>
        )}
      </div>
    </section>
  );
}

export function AvisoDadosDesatualizados({
  atualizadoEm,
  onTentarNovamente,
  tentando = false,
}: {
  atualizadoEm?: number;
  onTentarNovamente: () => void;
  tentando?: boolean;
}) {
  const hora = atualizadoEm
    ? new Date(atualizadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <EstadoErro
      compacto
      titulo="A atualização falhou"
      descricao={hora
        ? `Você está vendo os últimos dados carregados às ${hora}. Confira antes de agir.`
        : "Você está vendo os últimos dados carregados. Confira antes de agir."}
      onTentarNovamente={onTentarNovamente}
      tentando={tentando}
    />
  );
}
