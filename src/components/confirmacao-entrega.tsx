import { useEffect, useRef, useState } from "react";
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

type EstadoEnvio = "idle" | "preparando" | "enviando" | "salva" | "erro";

/**
 * Passo 4 do motorista: assinatura de quem recebeu, com foto e
 * ocorrência opcionais. Cada item salva na hora e mostra o estado.
 */
export function ConfirmacaoEntrega({
  entregaId,
  onAssinaturaSalva,
  onFotoSalva,
  onProvaPendenteChange,
}: {
  entregaId: string;
  onAssinaturaSalva?: () => void;
  onFotoSalva?: () => void;
  onProvaPendenteChange?: (pendente: boolean) => void;
}) {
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
    const assinaturaPendente = desenhado && estadoAssinatura !== "salva";
    const fotoPendente = ["preparando", "enviando", "erro"].includes(estadoFoto);
    onProvaPendenteChange?.(assinaturaPendente || fotoPendente);
  }, [desenhado, estadoAssinatura, estadoFoto, onProvaPendenteChange]);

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
    setDesenhado(false);
    setEstadoAssinatura("idle");
    setErroAssinatura("");
  };

  const salvarAssinatura = async () => {
    if (!desenhado || distanciaTraco.current < 8) {
      setErroAssinatura("Peça para a pessoa assinar no quadro antes de salvar.");
      return;
    }
    setEstadoAssinatura("enviando");
    setErroAssinatura("");
    const { error } = await supabase.from("evidencias").insert({
      entrega_id: entregaId,
      tipo: "assinatura",
      url: canvasRef.current!.toDataURL("image/png"),
    });
    if (error) {
      setEstadoAssinatura("erro");
      setErroAssinatura("A assinatura não foi salva. Confira a internet e toque em Tentar novamente.");
      return;
    }
    setEstadoAssinatura("salva");
    onAssinaturaSalva?.();
    toast.success("Assinatura salva");
  };

  const enviarFoto = async (preparada: FotoPreparada) => {
    setEstadoFoto("enviando");
    setErroFoto("");
    const { error } = await supabase.from("evidencias").insert({
      entrega_id: entregaId,
      tipo: "foto",
      url: preparada.dataUrl,
    });
    if (error) {
      setEstadoFoto("erro");
      setErroFoto("A foto foi preparada, mas não foi enviada. Confira a internet e tente novamente.");
      return;
    }
    setEstadoFoto("salva");
    onFotoSalva?.();
    toast.success("Foto salva");
  };

  const selecionarFoto = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (fotoPrevia) URL.revokeObjectURL(fotoPrevia);
    setFotoOriginal(arquivo);
    setFotoPrevia(URL.createObjectURL(arquivo));
    setFotoPreparada(null);
    setEstadoFoto("preparando");
    setErroFoto("");
    try {
      const preparada = await prepararFotoEvidencia(arquivo);
      setFotoPreparada(preparada);
      await enviarFoto(preparada);
    } catch (erro) {
      setEstadoFoto("erro");
      setErroFoto(erro instanceof Error ? erro.message : "Não foi possível preparar esta foto. Escolha outra imagem.");
    }
  };

  const removerFoto = () => {
    if (fotoPrevia) URL.revokeObjectURL(fotoPrevia);
    setFotoOriginal(null);
    setFotoPrevia(null);
    setFotoPreparada(null);
    setEstadoFoto("idle");
    setErroFoto("");
    if (inputFotoRef.current) inputFotoRef.current.value = "";
  };

  const registrarOcorrencia = async () => {
    if (!ocorrencia.trim()) return;
    setEstadoOcorrencia("enviando");
    const { error } = await supabase.from("ocorrencias").insert({
      entrega_id: entregaId,
      motivo: ocorrencia.trim(),
    });
    if (error) {
      setEstadoOcorrencia("erro");
      toast.error("Não deu para registrar a ocorrência. O texto ficou aqui para tentar de novo.");
      return;
    }
    setEstadoOcorrencia("salva");
    setOcorrencia("");
    toast.success("Ocorrência registrada");
  };

  const capturarGps = () => {
    setGps("Capturando GPS...");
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
            className="block h-40 w-full touch-none rounded-[10px] border border-input bg-white"
            style={{ touchAction: "none" }}
            onPointerDown={(evento) => {
              evento.preventDefault();
              evento.currentTarget.setPointerCapture(evento.pointerId);
              drawing.current = true;
              ultimoPonto.current = ponto(evento);
              setEstadoAssinatura("idle");
              setErroAssinatura("");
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
        <div className="mt-2 flex gap-2">
          <Button
            type="button"
            className="min-h-11 min-w-0 flex-1"
            disabled={!desenhado || estadoAssinatura === "enviando" || estadoAssinatura === "salva"}
            onClick={() => void salvarAssinatura()}
          >
            {estadoAssinatura === "enviando" ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Salvando assinatura...</>
            ) : estadoAssinatura === "salva" ? (
              <><Check className="h-4 w-4" /> Assinatura salva</>
            ) : estadoAssinatura === "erro" ? (
              <><RefreshCw className="h-4 w-4" /> Tentar novamente</>
            ) : "Salvar assinatura"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0"
            disabled={!desenhado && estadoAssinatura !== "salva"}
            onClick={limparAssinatura}
          >
            <Eraser className="h-4 w-4" /> Limpar
          </Button>
        </div>
        {erroAssinatura ? (
          <p className="mt-2 flex items-start gap-2 text-sm font-medium text-destructive" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {erroAssinatura}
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
          <div className="mt-3 overflow-hidden rounded-[10px] border bg-card">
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
                {estadoFoto === "salva" && <><Check className="h-4 w-4" /> Foto salva</>}
                {estadoFoto === "erro" && <><AlertTriangle className="h-4 w-4 shrink-0" /> {erroFoto}</>}
              </p>
              <div className="flex flex-wrap gap-2">
                {estadoFoto === "erro" && fotoPreparada && (
                  <Button type="button" className="min-h-11 flex-1" onClick={() => void enviarFoto(fotoPreparada)}>
                    <RefreshCw className="h-4 w-4" /> Tentar enviar de novo
                  </Button>
                )}
                {estadoFoto === "erro" && !fotoPreparada && fotoOriginal && (
                  <Button type="button" className="min-h-11 flex-1" onClick={() => void selecionarFoto(fotoOriginal)}>
                    <RefreshCw className="h-4 w-4" /> Preparar de novo
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 flex-1"
                  disabled={estadoFoto === "preparando" || estadoFoto === "enviando"}
                  onClick={() => inputFotoRef.current?.click()}
                >
                  <Camera className="h-4 w-4" /> Trocar foto
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={estadoFoto === "preparando" || estadoFoto === "enviando"}
                  onClick={removerFoto}
                >
                  <Trash2 className="h-4 w-4" /> Remover
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputFotoRef.current?.click()}
            className="mt-3 flex min-h-24 w-full flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-input bg-muted/25 px-4 py-4 text-sm font-semibold hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70"
          >
            <Camera className="h-6 w-6 text-bronze" />
            Tirar ou escolher foto
            <span className="text-xs font-normal text-muted-foreground">Você confere a prévia antes de concluir</span>
          </button>
        )}
      </section>

      <section>
        <p className="micro-label">Ocorrência (opcional)</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Só registre se aconteceu algum problema, como cliente ausente ou endereço errado.
        </p>
        <div className="mt-2 flex gap-2">
          <Input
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
        <Button type="button" variant="outline" className="min-h-11 w-full" onClick={capturarGps}>
          Capturar GPS agora (opcional)
        </Button>
        {gps && <p className="mt-2 text-sm text-muted-foreground" role="status">{gps}</p>}
      </section>
    </div>
  );
}
