import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { AlertTriangle, Camera, Check, Eraser, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  dimensoesCanvasAssinatura,
  formatarTamanho,
  prepararFotoEvidencia,
  type FotoPreparada,
} from "@/lib/foto-evidencia";
import { enfileirarOffline, lerFilaOffline, lerRascunhoOffline, novoIdOffline, removerDaFilaOffline, salvarRascunhoOffline } from "@/lib/fila-offline";
import { assinaturaEstaSalva, assinaturaPendente as calcularAssinaturaPendente, type EstadoEnvio } from "@/lib/assinatura-estado";
import { ehAppNativo, posicaoNativa, tirarFotoNativa, vibrarConfirmacao, vibrarErro } from "@/lib/nativo";

export interface EstadoProvaMotorista {
  pendente: boolean;
  avisoDispensa: string | null;
  ocorrenciaPendente: boolean;
  ocorrenciaTexto: string;
  assinaturaRegistrada: boolean;
  assinaturaSalvaLocalmente: boolean;
  fotoRegistrada: boolean;
}

export interface ConfirmacaoEntregaHandle {
  registrarOcorrencia: () => Promise<boolean>;
  abrirOcorrencia: () => void;
}

const TIMEOUT_ENVIO_MS = 12_000;

async function comTimeout<T>(promessa: PromiseLike<T>, rotulo: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promessa),
      new Promise<never>((_, rejeitar) => {
        timer = setTimeout(
          () => rejeitar(new Error(`${rotulo} demorou mais de 12 segundos. A internet pode estar oscilando.`)),
          TIMEOUT_ENVIO_MS,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Passo 4 do motorista: assinatura de quem recebeu, com foto e
 * ocorrência opcionais. Cada item salva na hora e mostra o estado.
 */
export const ConfirmacaoEntrega = forwardRef<ConfirmacaoEntregaHandle, {
  entregaId: string;
  onAssinaturaSalva?: () => void;
  onFotoSalva?: () => void;
  onProvaPendenteChange?: (pendente: boolean) => void;
  onEstadoChange?: (estado: EstadoProvaMotorista) => void;
}>(function ConfirmacaoEntrega({
  entregaId,
  onAssinaturaSalva,
  onFotoSalva,
  onProvaPendenteChange,
  onEstadoChange,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const drawing = useRef(false);
  const ultimoPonto = useRef<{ x: number; y: number } | null>(null);
  const distanciaTraco = useRef(0);
  const [desenhado, setDesenhado] = useState(false);
  const [estadoAssinatura, setEstadoAssinatura] = useState<EstadoEnvio>("idle");
  const [erroAssinatura, setErroAssinatura] = useState("");

  const inputFotoRef = useRef<HTMLInputElement>(null);
  const [fotoOriginal, setFotoOriginal] = useState<File | null>(null);
  const [fotoPrevia, setFotoPrevia] = useState<string | null>(null);
  const [fotoPreparada, setFotoPreparada] = useState<FotoPreparada | null>(null);
  const [estadoFoto, setEstadoFoto] = useState<EstadoEnvio>("idle");
  const [erroFoto, setErroFoto] = useState("");

  const [ocorrencia, setOcorrencia] = useState("");
  const [estadoOcorrencia, setEstadoOcorrencia] = useState<EstadoEnvio>("idle");
  const [gps, setGps] = useState("");
  const [assinaturaRegistrada, setAssinaturaRegistrada] = useState(false);
  const [assinaturaSalvaLocalmente, setAssinaturaSalvaLocalmente] = useState(false);
  const [fotoRegistrada, setFotoRegistrada] = useState(false);
  const [assinaturaDispensada, setAssinaturaDispensada] = useState(false);
  const [fotoDispensada, setFotoDispensada] = useState(false);
  const [secundariosAbertos, setSecundariosAbertos] = useState(false);
  const ocorrenciaRef = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null);
  const fotoDispensadaRef = useRef(false);
  const assinaturaClientId = useRef(novoIdOffline());
  // Geração do desenho atual: limpar ou redesenhar invalida a resposta
  // tardia de um envio anterior, que não pode marcar o desenho novo
  // (ou o quadro apagado) como salvo.
  const assinaturaGeracao = useRef(0);
  const assinaturaTocada = useRef(false);
  const fotoClientId = useRef(novoIdOffline());
  const ocorrenciaClientId = useRef(novoIdOffline());
  useEffect(() => { fotoDispensadaRef.current = fotoDispensada; }, [fotoDispensada]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ajustar = () => {
      const larguraCss = Math.floor(container.clientWidth);
      const alturaCss = 160;
      if (!larguraCss) return;
      const { largura, altura, escala } = dimensoesCanvasAssinatura(
        larguraCss,
        alturaCss,
        window.devicePixelRatio,
      );
      if (canvas.width === largura && canvas.height === altura) return;

      const desenhoAnterior = desenhado ? canvas.toDataURL("image/png") : null;
      canvas.width = largura;
      canvas.height = altura;
      canvas.style.width = `${larguraCss}px`;
      canvas.style.height = `${alturaCss}px`;

      const contexto = canvas.getContext("2d");
      if (!contexto) return;
      contexto.setTransform(escala, 0, 0, escala, 0, 0);
      contexto.lineWidth = 2.25;
      contexto.lineCap = "round";
      contexto.lineJoin = "round";
      contexto.strokeStyle = "#1c1917";

      if (desenhoAnterior) {
        const imagem = new Image();
        imagem.onload = () => {
          contexto.save();
          contexto.setTransform(1, 0, 0, 1, 0, 0);
          contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
          contexto.restore();
        };
        imagem.src = desenhoAnterior;
      }
    };

    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(container);
    return () => observador.disconnect();
  }, [desenhado]);

  useEffect(() => () => {
    if (fotoPrevia) URL.revokeObjectURL(fotoPrevia);
  }, [fotoPrevia]);
  useEffect(() => {
    void lerRascunhoOffline<string>(`ocorrencia-${entregaId}`).then((texto) => { if (texto) setOcorrencia(texto); });
  }, [entregaId]);
  // Assinatura salva no aparelho numa visita anterior volta para o
  // quadro como salva-local: dá para conferir, tentar enviar ou
  // limpar (limpar remove da fila). Sem isso ela ficava só no aviso
  // de rascunhos, sem como apagar.
  useEffect(() => {
    let cancelado = false;
    void lerFilaOffline().then((fila) => {
      if (cancelado || assinaturaTocada.current) return;
      const item = [...fila].reverse().find(
        (i) => i.tipo === "evidencia" && i.evidenciaTipo === "assinatura" && i.entregaId === entregaId,
      );
      if (!item || item.tipo !== "evidencia") return;
      const canvas = canvasRef.current;
      const contexto = canvas?.getContext("2d");
      if (!canvas || !contexto) return;
      const imagem = new Image();
      imagem.onload = () => {
        if (cancelado || assinaturaTocada.current) return;
        contexto.save();
        contexto.setTransform(1, 0, 0, 1, 0, 0);
        contexto.clearRect(0, 0, canvas.width, canvas.height);
        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
        contexto.restore();
        assinaturaClientId.current = item.id;
        distanciaTraco.current = 999;
        setDesenhado(true);
        setEstadoAssinatura("salva-local");
        setAssinaturaSalvaLocalmente(true);
      };
      imagem.src = item.url;
    });
    return () => { cancelado = true; };
  }, [entregaId]);
  useEffect(() => { void salvarRascunhoOffline(`ocorrencia-${entregaId}`, ocorrencia || null); }, [entregaId, ocorrencia]);

  useEffect(() => {
    const assinaturaPendente = calcularAssinaturaPendente(desenhado, estadoAssinatura, assinaturaDispensada);
    const fotoPendente = ["preparando", "enviando", "erro"].includes(estadoFoto) && !fotoDispensada;
    const dispensas = [
      assinaturaDispensada && desenhado && !assinaturaEstaSalva(estadoAssinatura)
        ? "Motorista concluiu sem salvar a assinatura desenhada por falha ou demora de envio."
        : null,
      fotoDispensada && ["preparando", "enviando", "erro"].includes(estadoFoto)
        ? "Motorista concluiu sem salvar a foto selecionada por falha ou demora de envio."
        : null,
    ].filter(Boolean);
    onProvaPendenteChange?.(assinaturaPendente || fotoPendente);
    onEstadoChange?.({
      pendente: assinaturaPendente || fotoPendente,
      avisoDispensa: dispensas.length ? dispensas.join(" ") : null,
      ocorrenciaPendente: Boolean(ocorrencia.trim()) || estadoOcorrencia === "enviando" || estadoOcorrencia === "erro",
      ocorrenciaTexto: ocorrencia.trim(),
      assinaturaRegistrada,
      assinaturaSalvaLocalmente,
      fotoRegistrada,
    });
  }, [desenhado, estadoAssinatura, estadoFoto, assinaturaDispensada, fotoDispensada, ocorrencia, estadoOcorrencia, assinaturaRegistrada, assinaturaSalvaLocalmente, fotoRegistrada, onProvaPendenteChange, onEstadoChange]);

  const ponto = (evento: React.PointerEvent<HTMLCanvasElement>) => {
    const retangulo = canvasRef.current!.getBoundingClientRect();
    return { x: evento.clientX - retangulo.left, y: evento.clientY - retangulo.top };
  };

  const limparAssinatura = () => {
    const canvas = canvasRef.current;
    const contexto = canvas?.getContext("2d");
    if (canvas && contexto) {
      contexto.save();
      contexto.setTransform(1, 0, 0, 1, 0, 0);
      contexto.clearRect(0, 0, canvas.width, canvas.height);
      contexto.restore();
    }
    drawing.current = false;
    ultimoPonto.current = null;
    distanciaTraco.current = 0;
    // Apagar de verdade: invalida envio em andamento, troca o
    // client_id (o próximo desenho é outra assinatura) e tira da
    // fila offline a versão ainda não enviada. Assinatura já
    // registrada no sistema continua registrada, como avisa a tela.
    assinaturaGeracao.current += 1;
    const idApagado = assinaturaClientId.current;
    assinaturaClientId.current = novoIdOffline();
    void removerDaFilaOffline(idApagado).catch(() => undefined);
    setDesenhado(false);
    setEstadoAssinatura("idle");
    setErroAssinatura("");
    setAssinaturaDispensada(false);
    setAssinaturaSalvaLocalmente(false);
  };

  const salvarAssinatura = async () => {
    if (!desenhado || distanciaTraco.current < 8) {
      setErroAssinatura("Peça para a pessoa assinar no quadro antes de salvar.");
      return;
    }
    const geracao = assinaturaGeracao.current;
    const clientId = assinaturaClientId.current;
    const atual = () => assinaturaGeracao.current === geracao && assinaturaClientId.current === clientId;
    setEstadoAssinatura("enviando");
    setErroAssinatura("");
    setAssinaturaDispensada(false);
    const urlAssinatura = canvasRef.current!.toDataURL("image/png");
    const envio = supabase.from("evidencias").upsert({
      entrega_id: entregaId, tipo: "assinatura", url: urlAssinatura, client_id: clientId,
    } as never, { onConflict: "client_id", ignoreDuplicates: true });
    // Se passar do timeout, o envio pode ainda chegar ao banco. Nesse
    // caso a assinatura fica registrada, mas só marca o quadro como
    // salvo se ele ainda for o mesmo desenho (não foi apagado nem
    // redesenhado por cima).
    void Promise.resolve(envio).then(({ error }) => {
      if (error) return;
      setAssinaturaRegistrada(true);
      void removerDaFilaOffline(clientId).catch(() => undefined);
      if (!atual()) return;
      setAssinaturaDispensada(false);
      setAssinaturaSalvaLocalmente(false);
      setEstadoAssinatura((estado) => (estado === "erro" || estado === "salva-local" ? "salva" : estado));
    });
    try {
      const { error } = await comTimeout(envio, "O envio da assinatura");
      if (error) throw error;
    } catch (erro) {
      // Sem internet ou com demora: guarda no aparelho e libera a
      // conclusão. A fila envia sozinha quando a conexão voltar.
      try {
        await enfileirarOffline({ id: clientId, tipo: "evidencia", criadoEm: new Date().toISOString(), entregaId, evidenciaTipo: "assinatura", url: urlAssinatura });
      } catch {
        if (!atual()) return;
        void vibrarErro();
        setEstadoAssinatura("erro");
        setErroAssinatura("Não foi possível salvar a assinatura nem no aparelho. Tente de novo, limpe o quadro ou continue sem salvar esta prova.");
        return;
      }
      if (!atual()) {
        // Apagou enquanto salvava: não deixa a versão apagada na fila.
        void removerDaFilaOffline(clientId).catch(() => undefined);
        return;
      }
      setEstadoAssinatura("salva-local");
      setAssinaturaSalvaLocalmente(true);
      setErroAssinatura(
        erro instanceof Error && erro.message.includes("12 segundos")
          ? "A internet demorou. A assinatura ficou salva neste aparelho e será enviada quando a conexão voltar. Pode concluir a entrega."
          : "Sem conexão agora. A assinatura ficou salva neste aparelho e será enviada quando a internet voltar. Pode concluir a entrega.",
      );
      toast.success("Assinatura salva no aparelho");
      return;
    }
    if (!atual()) return;
    void removerDaFilaOffline(clientId).catch(() => undefined);
    setEstadoAssinatura("salva");
    setAssinaturaRegistrada(true);
    setAssinaturaSalvaLocalmente(false);
    onAssinaturaSalva?.();
    void vibrarConfirmacao(); toast.success("Assinatura salva");
  };

  const enviarFoto = async (preparada: FotoPreparada) => {
    setEstadoFoto("enviando");
    setErroFoto("");
    if (!fotoDispensadaRef.current) setFotoDispensada(false);
    const envio = supabase.from("evidencias").upsert({
      entrega_id: entregaId, tipo: "foto", url: preparada.dataUrl, client_id: fotoClientId.current,
    } as never, { onConflict: "client_id", ignoreDuplicates: true });
    void Promise.resolve(envio).then(({ error }) => {
      if (!error) {
        setFotoRegistrada(true);
        setFotoDispensada(false);
        setEstadoFoto((atual) => (atual === "erro" ? "salva" : atual));
      }
    });
    try {
      const { error } = await comTimeout(envio, "O envio da foto");
      if (error) throw error;
    } catch (erro) {
      await enfileirarOffline({ id: fotoClientId.current, tipo: "evidencia", criadoEm: new Date().toISOString(), entregaId, evidenciaTipo: "foto", url: preparada.dataUrl });
      void vibrarErro();
      setEstadoFoto("erro");
      setErroFoto(
        erro instanceof Error && erro.message.includes("12 segundos")
          ? `${erro.message} A foto ficou aqui: tente de novo ou continue sem salvar esta prova.`
          : "A foto foi preparada, mas não foi enviada. Confira a internet, tente de novo ou continue sem salvar esta prova.",
      );
      return;
    }
    setEstadoFoto("salva");
    setFotoRegistrada(true);
    onFotoSalva?.();
    void vibrarConfirmacao(); toast.success("Foto salva");
  };

  const tirarFoto = async () => {
    if (ehAppNativo()) {
      const dataUrl = await tirarFotoNativa().catch(() => null);
      if (dataUrl) {
        fotoClientId.current = novoIdOffline();
        setFotoOriginal(null); setFotoPrevia(dataUrl); setFotoDispensada(false);
        const preparada = { dataUrl, bytes: Math.round(dataUrl.length * 0.75) } as FotoPreparada;
        setFotoPreparada(preparada); await enviarFoto(preparada); return;
      }
    }
    inputFotoRef.current?.click();
  };
  const selecionarFoto = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (fotoPrevia) URL.revokeObjectURL(fotoPrevia);
    setFotoOriginal(arquivo);
    setFotoPrevia(URL.createObjectURL(arquivo));
    setFotoPreparada(null);
    setEstadoFoto("preparando");
    setErroFoto("");
    setFotoDispensada(false);
    try {
      const preparada = await comTimeout(prepararFotoEvidencia(arquivo), "A preparação da foto");
      setFotoPreparada(preparada);
      await enviarFoto(preparada);
    } catch (erro) {
      void vibrarErro();
      setEstadoFoto("erro");
      setErroFoto(erro instanceof Error ? `${erro.message} Tente de novo ou continue sem salvar esta prova.` : "Não foi possível preparar esta foto. Escolha outra imagem ou continue sem salvar esta prova.");
    }
  };

  const removerFoto = () => {
    if (fotoPrevia) URL.revokeObjectURL(fotoPrevia);
    setFotoOriginal(null);
    setFotoPrevia(null);
    setFotoPreparada(null);
    setEstadoFoto("idle");
    setErroFoto("");
    setFotoDispensada(false);
    if (inputFotoRef.current) inputFotoRef.current.value = "";
  };

  const registrarOcorrencia = async (): Promise<boolean> => {
    const texto = ocorrencia.trim();
    if (!texto) return true;
    setEstadoOcorrencia("enviando");
    const envio = supabase.from("ocorrencias").upsert({ entrega_id: entregaId, motivo: texto, client_id: ocorrenciaClientId.current } as never, { onConflict: "client_id", ignoreDuplicates: true });
    void Promise.resolve(envio).then(({ error }) => {
      if (!error) {
        setEstadoOcorrencia((atual) => (atual === "erro" ? "salva" : atual));
        setOcorrencia((atual) => (atual.trim() === texto ? "" : atual));
      }
    });
    try {
      const { error } = await comTimeout(envio, "O registro da ocorrência");
      if (error) throw error;
    } catch {
      await enfileirarOffline({ id: ocorrenciaClientId.current, tipo: "ocorrencia", criadoEm: new Date().toISOString(), entregaId, motivo: texto });
      void vibrarErro();
      setEstadoOcorrencia("erro");
      toast.error("Não deu para registrar a ocorrência. O texto ficou aqui para tentar de novo.");
      return false;
    }
    setEstadoOcorrencia("salva");
    setOcorrencia("");
    void vibrarConfirmacao(); toast.success("Ocorrência registrada"); ocorrenciaClientId.current = novoIdOffline();
    return true;
  };

  useImperativeHandle(ref, () => ({
    registrarOcorrencia,
    abrirOcorrencia: () => {
      setSecundariosAbertos(true);
      requestAnimationFrame(() => {
        ocorrenciaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        ocorrenciaRef.current?.focus({ preventScroll: true });
      });
    },
  }));

  const capturarGps = async () => {
    setGps("Capturando GPS...");
    const nativa = await posicaoNativa();
    if (nativa) {
      const { error } = await supabase.from("localizacoes").insert({ entrega_id: entregaId, lat: nativa.lat, lng: nativa.lng });
      setGps(error ? "Posição capturada, mas não foi enviada. A entrega pode continuar." : "Posição registrada agora.");
      return;
    }
    navigator.geolocation?.getCurrentPosition(
      async (posicao) => {
        const { error } = await supabase.from("localizacoes").insert({
          entrega_id: entregaId,
          lat: posicao.coords.latitude,
          lng: posicao.coords.longitude,
        });
        setGps(error
          ? "Posição capturada, mas não foi enviada. A entrega pode continuar."
          : "Posição registrada agora.");
      },
      () => setGps("GPS negado ou indisponível. A entrega pode continuar normalmente."),
      { timeout: 8000 },
    );
  };

  return (
    <div className="painel space-y-6 p-5">
      <section>
        <p className="micro-label">Assinatura de quem recebeu</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Entregue o celular para a pessoa assinar no quadro, com o dedo.
        </p>
        <div ref={containerRef} className="mt-2 w-full">
          <canvas
            ref={canvasRef}
            aria-label="Quadro para a assinatura de quem recebeu"
            className="block h-40 w-full touch-none rounded-md border border-input bg-white"
            style={{ touchAction: "none" }}
            onPointerDown={(evento) => {
              evento.preventDefault();
              evento.currentTarget.setPointerCapture(evento.pointerId);
              drawing.current = true;
              assinaturaTocada.current = true;
              ultimoPonto.current = ponto(evento);
              if (estadoAssinatura !== "idle") {
                // Desenhar por cima de assinatura já salva, salva no
                // aparelho ou com erro é uma assinatura nova: outro
                // client_id, sem reaproveitar o envio anterior.
                assinaturaGeracao.current += 1;
                if (estadoAssinatura === "erro" || estadoAssinatura === "salva-local") {
                  void removerDaFilaOffline(assinaturaClientId.current).catch(() => undefined);
                  setAssinaturaSalvaLocalmente(false);
                }
                assinaturaClientId.current = novoIdOffline();
              }
              setEstadoAssinatura("idle");
              setErroAssinatura("");
              setAssinaturaDispensada(false);
              const contexto = canvasRef.current!.getContext("2d")!;
              contexto.beginPath();
              contexto.moveTo(ultimoPonto.current.x, ultimoPonto.current.y);
              contexto.lineTo(ultimoPonto.current.x + 0.01, ultimoPonto.current.y + 0.01);
              contexto.stroke();
            }}
            onPointerMove={(evento) => {
              if (!drawing.current || !ultimoPonto.current) return;
              evento.preventDefault();
              const atual = ponto(evento);
              const contexto = canvasRef.current!.getContext("2d")!;
              contexto.beginPath();
              contexto.moveTo(ultimoPonto.current.x, ultimoPonto.current.y);
              contexto.lineTo(atual.x, atual.y);
              contexto.stroke();
              distanciaTraco.current += Math.hypot(
                atual.x - ultimoPonto.current.x,
                atual.y - ultimoPonto.current.y,
              );
              if (distanciaTraco.current >= 8) setDesenhado(true);
              ultimoPonto.current = atual;
            }}
            onPointerUp={() => { drawing.current = false; ultimoPonto.current = null; }}
            onPointerCancel={() => { drawing.current = false; ultimoPonto.current = null; }}
          />
        </div>
        <div className="mt-3 space-y-3">
          <Button
            type="button"
            className="min-h-12 w-full"
            disabled={!desenhado || estadoAssinatura === "enviando" || estadoAssinatura === "salva"}
            onClick={() => void salvarAssinatura()}
          >
            {estadoAssinatura === "enviando" ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Salvando assinatura...</>
            ) : estadoAssinatura === "salva" ? (
              <><Check className="h-4 w-4" /> Assinatura registrada</>
            ) : estadoAssinatura === "salva-local" ? (
              <><Check className="h-4 w-4" /> Salva no aparelho · Tentar enviar</>
            ) : estadoAssinatura === "erro" ? (
              <><RefreshCw className="h-4 w-4" /> Tentar salvar de novo</>
            ) : "Salvar assinatura"}
          </Button>
          {desenhado && !assinaturaEstaSalva(estadoAssinatura) && (estadoAssinatura === "erro" || estadoAssinatura === "enviando") && !assinaturaDispensada && (
            <Button type="button" variant="outline" className="min-h-12 w-full border-warning/60 font-semibold" onClick={() => setAssinaturaDispensada(true)}>
              Continuar sem salvar esta prova
            </Button>
          )}
          {assinaturaDispensada && desenhado && !assinaturaEstaSalva(estadoAssinatura) && (
            <p className="text-sm font-medium text-warning-foreground" role="status">
              Você escolheu continuar sem salvar a assinatura. Isso fica registrado nas observações da entrega.
            </p>
          )}
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 px-4 text-muted-foreground"
              disabled={!desenhado && !assinaturaEstaSalva(estadoAssinatura)}
              onClick={limparAssinatura}
            >
              <Eraser className="h-4 w-4" /> {assinaturaRegistrada ? "Limpar quadro" : "Limpar rascunho"}
            </Button>
          </div>
          {assinaturaRegistrada && (
            <p className="text-xs text-muted-foreground">
              Já existe assinatura registrada no sistema. Limpar o quadro não apaga a registrada. Desenhar e salvar de novo adiciona outra.
            </p>
          )}
        </div>
        {erroAssinatura ? (
          <p className={`mt-2 flex items-start gap-2 text-sm font-medium ${estadoAssinatura === "salva-local" ? "text-success" : "text-destructive"}`} role={estadoAssinatura === "salva-local" ? "status" : "alert"}>
            {estadoAssinatura === "salva-local"
              ? <Check className="mt-0.5 h-4 w-4 shrink-0" />
              : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />} {erroAssinatura}
          </p>
        ) : !desenhado && (
          <p className="mt-2 text-xs text-muted-foreground">
            Se a pessoa não puder assinar, continue só com o nome dela.
          </p>
        )}
      </section>

      <section>
        <p className="micro-label">Foto da entrega (opcional)</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Tire uma foto do pacote entregue ou da fachada, se a loja pedir. A foto é reduzida antes do envio.
        </p>
        <input
          ref={inputFotoRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="Selecionar foto da entrega"
          onChange={(evento) => void selecionarFoto(evento.target.files?.[0])}
        />
        {fotoPrevia ? (
          <div className="mt-3 overflow-hidden rounded-md border bg-card">
            <img src={fotoPrevia} alt="Prévia da foto da entrega" className="max-h-64 w-full bg-muted/40 object-contain" />
            <div className="space-y-3 p-3">
              <p className="truncate text-xs text-muted-foreground">
                {fotoOriginal?.name}
                {fotoOriginal ? ` · original ${formatarTamanho(fotoOriginal.size)}` : ""}
                {fotoPreparada ? ` · envio ${formatarTamanho(fotoPreparada.bytes)}` : ""}
              </p>
              <p
                className={`flex items-center gap-2 text-sm font-medium ${estadoFoto === "erro" ? "text-destructive" : estadoFoto === "salva" ? "text-success" : "text-muted-foreground"}`}
                role={estadoFoto === "erro" ? "alert" : "status"}
              >
                {estadoFoto === "preparando" && <><Loader2 className="h-4 w-4 animate-spin" /> Preparando e comprimindo a foto...</>}
                {estadoFoto === "enviando" && <><Loader2 className="h-4 w-4 animate-spin" /> Enviando foto...</>}
                {estadoFoto === "salva" && <><Check className="h-4 w-4" /> Foto registrada no sistema</>}
                {estadoFoto === "erro" && <><AlertTriangle className="h-4 w-4 shrink-0" /> {erroFoto}</>}
              </p>
              <div className="space-y-3">
                {estadoFoto === "erro" && fotoPreparada && (
                  <Button type="button" className="min-h-12 w-full" onClick={() => void enviarFoto(fotoPreparada)}>
                    <RefreshCw className="h-4 w-4" /> Tentar enviar de novo
                  </Button>
                )}
                {estadoFoto === "erro" && !fotoPreparada && fotoOriginal && (
                  <Button type="button" className="min-h-12 w-full" onClick={() => void selecionarFoto(fotoOriginal)}>
                    <RefreshCw className="h-4 w-4" /> Preparar de novo
                  </Button>
                )}
                {["preparando", "enviando", "erro"].includes(estadoFoto) && !fotoDispensada && (
                  <Button type="button" variant="outline" className="min-h-12 w-full border-warning/60 font-semibold" onClick={() => setFotoDispensada(true)}>
                    Continuar sem salvar esta prova
                  </Button>
                )}
                {fotoDispensada && ["preparando", "enviando", "erro"].includes(estadoFoto) && (
                  <p className="text-sm font-medium text-warning-foreground" role="status">
                    Você escolheu continuar sem salvar a foto. Isso fica registrado nas observações da entrega.
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-12 w-full"
                  disabled={estadoFoto === "preparando" || estadoFoto === "enviando"}
                  onClick={() => void tirarFoto()}
                >
                  <Camera className="h-4 w-4" /> {fotoRegistrada ? "Adicionar outra foto" : "Trocar foto da tela"}
                </Button>
                <div className="flex justify-end pt-1">
                  <Button type="button" variant="ghost" className="min-h-11 px-4 text-muted-foreground" onClick={removerFoto}>
                    <Trash2 className="h-4 w-4" /> Remover da tela
                  </Button>
                </div>
                {fotoRegistrada && (
                  <p className="text-xs text-muted-foreground">
                    Já existe foto registrada no sistema. Remover da tela ou adicionar outra não apaga a registrada.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void tirarFoto()}
            className="mt-3 flex min-h-24 w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-input bg-muted/25 px-4 py-4 text-sm font-semibold hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
          >
            <Camera className="h-6 w-6 text-bronze" />
            Tirar ou escolher foto
            <span className="text-xs font-normal text-muted-foreground">A foto é enviada ao selecionar. Confira a prévia e o estado abaixo</span>
          </button>
        )}
      </section>

      <details
        className="rounded-md border bg-card/60 px-4 py-2"
        open={secundariosAbertos}
        onToggle={(evento) => setSecundariosAbertos(evento.currentTarget.open)}
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
          <span>Ocorrência e GPS manual (opcional)</span>
          <span className="text-sm font-medium text-muted-foreground">
            {ocorrencia.trim() ? "Texto pendente" : secundariosAbertos ? "Recolher" : "Abrir"}
          </span>
        </summary>
      <section className="pb-3 pt-2">
        <p className="micro-label">Ocorrência (opcional)</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Só registre se aconteceu algum problema, como cliente ausente ou endereço errado.
        </p>
        <div className="mt-2 flex gap-2">
          <Input
            ref={ocorrenciaRef as never}
            className="min-h-11 min-w-0 flex-1"
            placeholder="O que aconteceu?"
            value={ocorrencia}
            onChange={(evento) => {
              setOcorrencia(evento.target.value);
              if (estadoOcorrencia !== "enviando") setEstadoOcorrencia("idle");
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 border-bronze/45 bg-bronze/8 font-semibold text-foreground hover:bg-bronze/15"
            disabled={!ocorrencia.trim() || estadoOcorrencia === "enviando"}
            onClick={() => void registrarOcorrencia()}
          >
            {estadoOcorrencia === "enviando" ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Registrando...</>
            ) : estadoOcorrencia === "erro" ? (
              <><RefreshCw className="h-4 w-4" /> Tentar de novo</>
            ) : "Registrar"}
          </Button>
        </div>
        {estadoOcorrencia === "salva" && (
          <p className="mt-2 flex items-center gap-1 text-sm font-medium text-success">
            <Check className="h-4 w-4" /> Ocorrência registrada
          </p>
        )}
      </section>

      <section>
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => void capturarGps()}>
          Capturar GPS agora (opcional)
        </Button>
        {gps && <p className="mt-2 text-sm text-muted-foreground" role="status">{gps}</p>}
      </section>
      </details>
    </div>
  );
});
