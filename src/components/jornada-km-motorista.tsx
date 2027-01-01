import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Camera, Check, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { EstadoErro } from "@/components/estado-erro";
import { prepararFotoEvidencia } from "@/lib/foto-evidencia";
import {
  acaoPendenteJornadaKm,
  dataHojeSaoPaulo,
  formatarKm,
  KM_JORNADA_SELECT,
  parseKm,
  validarFechamentoKm,
  type JornadaKm,
} from "@/lib/km";

function FotoPainel({
  rotulo,
  previa,
  onSelecionar,
  onRemover,
  preparando,
}: {
  rotulo: string;
  previa: string | null;
  onSelecionar: (arquivo: File | undefined) => void;
  onRemover: () => void;
  preparando: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label={rotulo}
        onChange={(e) => onSelecionar(e.target.files?.[0])}
      />
      {previa ? (
        <div className="overflow-hidden rounded-md border bg-card">
          <img src={previa} alt={`Prévia: ${rotulo}`} className="max-h-44 w-full object-contain bg-muted/40" />
          <div className="flex flex-wrap gap-2 p-3">
            <button type="button" className="min-h-11 flex-1 rounded-md border px-3 text-sm font-semibold" onClick={() => inputRef.current?.click()}>
              Trocar foto
            </button>
            <button type="button" className="min-h-11 rounded-md px-3 text-sm font-semibold text-muted-foreground" onClick={onRemover}>
              <Trash2 className="mr-1 inline h-4 w-4" /> Remover
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={preparando}
          onClick={() => inputRef.current?.click()}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-md border border-dashed border-input bg-muted/25 px-4 text-sm font-semibold disabled:opacity-60"
        >
          {preparando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5 text-bronze" />}
          {preparando ? "Preparando foto..." : rotulo}
        </button>
      )}
    </div>
  );
}


export function useJornadaKmAtual(motoristaId: string | null, hoje = dataHojeSaoPaulo()) {
  return useQuery({
    queryKey: ["km-jornada-hoje", motoristaId, hoje],
    enabled: Boolean(motoristaId),
    queryFn: async (): Promise<JornadaKm | null> => {
      const { data, error } = await supabase
        .from("km_jornadas")
        .select(KM_JORNADA_SELECT)
        .eq("motorista_id", motoristaId!)
        .lte("data", hoje)
        .order("data", { ascending: false })
        .limit(5);
      if (error) throw error;
      const jornadas = (data ?? []) as unknown as JornadaKm[];
      // Jornada aberta de ontem continua visível para fechar antes
      // de abrir a de hoje. Fechada antiga não volta para a tela.
      return jornadas.find((j) => j.status === "aberto")
        ?? jornadas.find((j) => j.data === hoje)
        ?? null;
    },
  });
}

/**
 * Faixa compacta de Pendentes: só aparece com ação pendente.
 * Aberta hoje ou fechada hoje não ocupam a tela das entregas.
 */
export function FaixaJornadaKmPendente({ motoristaId }: { motoristaId: string | null }) {
  const hoje = dataHojeSaoPaulo();
  const consulta = useJornadaKmAtual(motoristaId, hoje);
  if (!motoristaId || consulta.isLoading) return null;
  const acao = consulta.isError && !consulta.data
    ? "erro"
    : acaoPendenteJornadaKm(consulta.data, hoje);
  if (!acao) return null;
  const texto = acao === "abrir-hoje"
    ? "Abrir KM de hoje"
    : acao === "fechar-anterior"
      ? "Fechar jornada aberta de ontem"
      : "Jornada de KM não carregou. Toque para tentar";
  return (
    <Link
      to="/app/jornada-km"
      className="painel nao-selecionavel flex min-h-11 items-center justify-between gap-3 border-l-4 border-l-bronze px-4 py-2 text-sm font-semibold transition-colors hover:bg-muted/40"
    >
      <span className="min-w-0 truncate">{texto}</span>
      <span className="shrink-0 underline decoration-bronze underline-offset-4">Abrir</span>
    </Link>
  );
}

export function JornadaKmMotorista({ motoristaId }: { motoristaId: string | null }) {
  const qc = useQueryClient();
  const hoje = dataHojeSaoPaulo();
  const [kmInicial, setKmInicial] = useState("");
  const [kmFinal, setKmFinal] = useState("");
  const [observacao, setObservacao] = useState("");
  const [fotoInicial, setFotoInicial] = useState<string | null>(null);
  const [fotoFinal, setFotoFinal] = useState<string | null>(null);
  const [preparando, setPreparando] = useState<"inicial" | "final" | null>(null);
  const [erroFoto, setErroFoto] = useState("");
  const [confirmarAbsurdo, setConfirmarAbsurdo] = useState(false);

  const consulta = useJornadaKmAtual(motoristaId, hoje);
  const jornada = consulta.data;

  const selecionarFoto = async (qual: "inicial" | "final", arquivo: File | undefined) => {
    if (!arquivo) return;
    setPreparando(qual);
    setErroFoto("");
    try {
      const preparada = await prepararFotoEvidencia(arquivo);
      if (qual === "inicial") setFotoInicial(preparada.dataUrl);
      else setFotoFinal(preparada.dataUrl);
    } catch {
      setErroFoto("Não foi possível preparar esta foto. A jornada pode continuar sem foto ou você pode escolher outra.");
    } finally {
      setPreparando(null);
    }
  };

  const abrir = useMutation({
    mutationFn: async () => {
      const inicial = parseKm(kmInicial);
      if (inicial == null) throw new Error("Informe o KM inicial do hodômetro.");
      const { error } = await supabase.from("km_jornadas").insert({
        motorista_id: motoristaId!,
        data: hoje,
        km_inicial: inicial,
        foto_inicial_url: fotoInicial,
        status: "aberto",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Jornada de KM aberta");
      qc.invalidateQueries({ queryKey: ["km-jornada-hoje"] });
    },
    onError: () => toast.error("Não deu para abrir a jornada. Os dados ficaram aqui para tentar de novo."),
  });

  const fechar = useMutation({
    mutationFn: async () => {
      if (!jornada) throw new Error("Jornada não encontrada.");
      const validacao = validarFechamentoKm(Number(jornada.km_inicial), parseKm(kmFinal));
      if (!validacao.ok) throw new Error(validacao.erro ?? "Confira o KM final.");
      const { error } = await supabase
        .from("km_jornadas")
        .update({
          km_final: parseKm(kmFinal),
          foto_final_url: fotoFinal,
          observacao: observacao.trim() || null,
          status: "pendente",
        })
        .eq("id", jornada.id);
      if (error) throw error;
      return jornada.id;
    },
    onSuccess: (jornadaId) => {
      toast.success("Jornada fechada. O GPS será conferido em segundo plano.");
      qc.invalidateQueries({ queryKey: ["km-jornada-hoje"] });
      // Não bloqueia o motorista: confronto roda depois e a tela atualiza.
      void supabase.rpc("calcular_km_gps_jornada", { _jornada_id: jornadaId }).then(({ error }) => {
        if (error) {
          toast.error("A jornada fechou, mas o confronto de GPS falhou agora. O administrador pode recalcular.");
        }
        qc.invalidateQueries({ queryKey: ["km-jornada-hoje"] });
      });
    },
    onError: (e: Error) => toast.error(e.message.includes("KM") ? e.message : "Não deu para fechar a jornada. Os dados ficaram aqui para tentar de novo."),
  });

  if (!motoristaId) return null;
  if (consulta.isLoading) {
    return <section className="painel p-5 text-sm text-muted-foreground" aria-busy="true">Carregando jornada de KM...</section>;
  }
  if (consulta.isError && !jornada) {
    return (
      <EstadoErro
        titulo="Não foi possível carregar a jornada de KM"
        descricao="A rota continua normalmente. Tente carregar a jornada de novo quando a internet voltar."
        onTentarNovamente={() => void consulta.refetch()}
        tentando={consulta.isFetching}
      />
    );
  }

  const validacao = jornada ? validarFechamentoKm(Number(jornada.km_inicial), parseKm(kmFinal)) : null;

  return (
    <section className="painel space-y-4 p-5" aria-label="Jornada de KM">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="micro-label">Controle de KM</p>
          <h2 className="mt-1 text-lg font-semibold">{jornada && jornada.data !== hoje ? `Jornada de ${jornada.data.split("-").reverse().join("/")}` : "Jornada de hoje"}</h2>
        </div>
        {jornada && (
          <span className="rounded-full border px-3 py-1 text-xs font-semibold capitalize">
            {jornada.status === "pendente" ? "Aguardando aprovação" : jornada.status}
          </span>
        )}
      </div>

      {!jornada && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Antes de sair, registre o hodômetro. Isso não trava a rota.
          </p>
          <label className="block">
            <span className="text-sm font-semibold">KM inicial do hodômetro</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              value={kmInicial}
              onChange={(e) => setKmInicial(e.target.value)}
              placeholder="Ex.: 123456"
              className="campo mt-1 min-h-12 w-full px-3 text-base tabular-nums"
            />
          </label>
          <FotoPainel
            rotulo="Foto do painel (opcional)"
            previa={fotoInicial}
            preparando={preparando === "inicial"}
            onSelecionar={(f) => void selecionarFoto("inicial", f)}
            onRemover={() => setFotoInicial(null)}
          />
          {erroFoto && <p className="text-sm font-medium text-destructive" role="alert">{erroFoto}</p>}
          <button
            type="button"
            disabled={abrir.isPending || parseKm(kmInicial) == null}
            onClick={() => abrir.mutate()}
            className="min-h-12 w-full rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
          >
            {abrir.isPending ? "Abrindo jornada..." : "Abrir jornada"}
          </button>
        </div>
      )}

      {jornada?.status === "aberto" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            KM inicial registrado: <strong className="tabular-nums text-foreground">{formatarKm(jornada.km_inicial)}</strong>
          </p>
          <label className="block">
            <span className="text-sm font-semibold">KM final do hodômetro</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              value={kmFinal}
              onChange={(e) => { setKmFinal(e.target.value); setConfirmarAbsurdo(false); }}
              placeholder="Ex.: 123576"
              className="campo mt-1 min-h-12 w-full px-3 text-base tabular-nums"
            />
          </label>
          {validacao?.ok && (
            <p className="text-sm tabular-nums" role="status">
              KM do dia: <strong>{formatarKm(validacao.declarado)}</strong>
            </p>
          )}
          {kmFinal && validacao && !validacao.ok && (
            <p className="flex gap-2 text-sm font-medium text-destructive" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {validacao.erro}
            </p>
          )}
          {validacao?.absurdo && (
            <div className="rounded-md border border-warning/50 bg-warning/10 p-3 text-sm">
              <p className="font-semibold">Esse KM do dia parece muito alto. Confira o hodômetro.</p>
              <label className="mt-2 flex min-h-11 items-center gap-3">
                <input type="checkbox" className="h-5 w-5" checked={confirmarAbsurdo} onChange={(e) => setConfirmarAbsurdo(e.target.checked)} />
                Conferi e quero fechar assim mesmo
              </label>
            </div>
          )}
          <FotoPainel
            rotulo="Foto final do painel (opcional)"
            previa={fotoFinal}
            preparando={preparando === "final"}
            onSelecionar={(f) => void selecionarFoto("final", f)}
            onRemover={() => setFotoFinal(null)}
          />
          <label className="block">
            <span className="text-sm font-semibold">Observação (opcional)</span>
            <input
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: desvio por interdição"
              className="campo mt-1 min-h-12 w-full px-3 text-base"
            />
          </label>
          {erroFoto && <p className="text-sm font-medium text-destructive" role="alert">{erroFoto}</p>}
          <button
            type="button"
            disabled={fechar.isPending || !validacao?.ok || (validacao.absurdo && !confirmarAbsurdo)}
            onClick={() => fechar.mutate()}
            className="min-h-12 w-full rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50"
          >
            {fechar.isPending ? "Fechando jornada..." : "Fechar jornada"}
          </button>
        </div>
      )}

      {jornada && jornada.status !== "aberto" && (
        <div className="space-y-3">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="micro-label">KM inicial</dt><dd className="mt-1 tabular-nums">{formatarKm(jornada.km_inicial)}</dd></div>
            <div><dt className="micro-label">KM final</dt><dd className="mt-1 tabular-nums">{formatarKm(jornada.km_final)}</dd></div>
            <div><dt className="micro-label">KM declarado</dt><dd className="mt-1 font-semibold tabular-nums">{formatarKm(jornada.km_declarado)}</dd></div>
            <div>
              <dt className="micro-label">KM GPS</dt>
              <dd className="mt-1 tabular-nums">{jornada.km_gps_estimado == null ? "Sem dados de GPS" : formatarKm(jornada.km_gps_estimado)}</dd>
            </div>
          </dl>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Check className="h-4 w-4 text-success" />
            Jornada fechada e travada para alteração. Correção só com o administrador.
          </p>
          <button
            type="button"
            className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold"
            onClick={() => void consulta.refetch()}
          >
            <RefreshCw className="h-4 w-4" /> Atualizar conferência
          </button>
        </div>
      )}
    </section>
  );
}
