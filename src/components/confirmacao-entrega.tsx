import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check } from "lucide-react";
import { toast } from "sonner";

/**
 * Passo 3 do motorista: assinatura de quem recebeu, com foto e
 * ocorrência opcionais. Cada item salva na hora e mostra que salvou,
 * para o motorista não ficar na dúvida antes de concluir.
 */
export function ConfirmacaoEntrega({
  entregaId,
  onAssinaturaSalva,
  onFotoSalva,
}: {
  entregaId: string;
  onAssinaturaSalva?: () => void;
  onFotoSalva?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [desenhado, setDesenhado] = useState(false);
  const [assinaturaSalva, setAssinaturaSalva] = useState(false);
  const [fotoSalva, setFotoSalva] = useState(false);
  const [ocorrencia, setOcorrencia] = useState("");
  const [gps, setGps] = useState("");

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const salvarEvidencia = async (tipo: string, url: string) => {
    const { error } = await supabase.from("evidencias").insert({ entrega_id: entregaId, tipo, url });
    if (error) {
      toast.error("Não deu para salvar. Confira a internet e tente de novo.");
      return;
    }
    if (tipo === "assinatura") {
      setAssinaturaSalva(true);
      onAssinaturaSalva?.();
      toast.success("Assinatura salva");
    } else {
      setFotoSalva(true);
      onFotoSalva?.();
      toast.success("Foto salva");
    }
  };

  const capturarGps = () => {
    setGps("Capturando GPS...");
    navigator.geolocation?.getCurrentPosition(
      async (p) => {
        setGps(`GPS capturado: ${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`);
        await supabase.from("localizacoes").insert({ entrega_id: entregaId, lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => setGps("GPS negado ou indisponível. A entrega pode continuar normalmente."),
      { timeout: 8000 },
    );
  };

  return (
    <div className="space-y-5 painel p-5">
      <div>
        <p className="micro-label">Assinatura de quem recebeu</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Entregue o celular para a pessoa assinar no quadro abaixo, com o dedo. Depois toque em Salvar assinatura.
        </p>
        <canvas
          ref={canvasRef}
          width={640}
          height={180}
          aria-label="Quadro para a assinatura de quem recebeu"
          className="mt-2 h-40 w-full touch-none rounded-[10px] border border-input bg-white"
          onPointerDown={(e) => {
            drawing.current = true;
            setDesenhado(true);
            setAssinaturaSalva(false);
            const c = canvasRef.current!.getContext("2d")!;
            const p = pos(e);
            c.beginPath();
            c.moveTo(p.x, p.y);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const c = canvasRef.current!.getContext("2d")!;
            const p = pos(e);
            c.lineWidth = 2;
            c.lineTo(p.x, p.y);
            c.stroke();
          }}
          onPointerUp={() => { drawing.current = false; }}
        />
        <div className="mt-2 flex gap-2">
          <Button
            type="button"
            className="min-w-0 flex-1"
            disabled={!desenhado}
            onClick={() => salvarEvidencia("assinatura", canvasRef.current!.toDataURL("image/png"))}
          >
            {assinaturaSalva ? <><Check className="h-4 w-4" /> Assinatura salva</> : "Salvar assinatura"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              canvasRef.current!.getContext("2d")!.clearRect(0, 0, 640, 180);
              setDesenhado(false);
              setAssinaturaSalva(false);
            }}
          >
            Limpar
          </Button>
        </div>
        {!desenhado && (
          <p className="mt-2 text-xs text-muted-foreground">
            Se a pessoa não puder assinar, você pode continuar só com o nome dela no passo seguinte.
          </p>
        )}
      </div>

      <label className="block">
        <span className="micro-label">Foto da entrega (opcional)</span>
        <span className="mt-1 block text-sm text-muted-foreground">
          Tire uma foto do pacote entregue ou da fachada, se a loja pedir.
        </span>
        <Input
          type="file"
          accept="image/*"
          capture="environment"
          className="mt-2"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => salvarEvidencia("foto", String(r.result));
            r.readAsDataURL(f);
          }}
        />
        {fotoSalva && (
          <span className="mt-1 flex items-center gap-1 text-sm font-medium text-success">
            <Check className="h-4 w-4" /> Foto salva
          </span>
        )}
      </label>

      <div>
        <span className="micro-label">Ocorrência (opcional)</span>
        <p className="mt-1 text-sm text-muted-foreground">
          Só registre se aconteceu algum problema, como cliente ausente ou endereço errado.
        </p>
        <div className="mt-2 flex gap-2">
          <Input
            className="min-w-0 flex-1"
            placeholder="O que aconteceu?"
            value={ocorrencia}
            onChange={(e) => setOcorrencia(e.target.value)}
          />
          <Button
            type="button"
            variant="destructive"
            disabled={!ocorrencia.trim()}
            onClick={async () => {
              const { error } = await supabase.from("ocorrencias").insert({ entrega_id: entregaId, motivo: ocorrencia });
              if (error) toast.error("Não deu para registrar. Tente de novo.");
              else {
                toast.success("Ocorrência registrada");
                setOcorrencia("");
              }
            }}
          >
            Registrar
          </Button>
        </div>
      </div>

      <div>
        <Button type="button" variant="outline" className="w-full" onClick={capturarGps}>
          Capturar GPS agora (opcional)
        </Button>
        {gps && <p className="mt-2 text-sm text-muted-foreground">{gps}</p>}
      </div>
    </div>
  );
}
