import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
export function ConfirmacaoEntrega({ entregaId }: { entregaId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [ocorrencia, setOcorrencia] = useState("");
  const [gps, setGps] = useState("");
  const pos = (e: React.PointerEvent) => { const r = canvasRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const salvarEvidencia = async (tipo: string, url: string) => { const { error } = await supabase.from("evidencias").insert({ entrega_id: entregaId, tipo, url }); if (error) toast.error(error.message); else toast.success(tipo === "assinatura" ? "Assinatura salva" : "Foto salva"); };
  const capturarGps = () => { setGps("Capturando GPS..."); navigator.geolocation?.getCurrentPosition(async (p) => { setGps(`GPS capturado: ${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`); await supabase.from("localizacoes").insert({ entrega_id: entregaId, lat: p.coords.latitude, lng: p.coords.longitude }); }, () => setGps("GPS negado ou indisponível — entrega pode continuar"), { timeout: 8000 }); };
  return (<div className="space-y-4 painel p-4">
    <div><p className="micro-label">Assinatura do recebedor</p><canvas ref={canvasRef} width={640} height={180} className="mt-2 h-40 w-full touch-none rounded-[10px] border border-input bg-white" onPointerDown={(e) => { drawing.current = true; const c = canvasRef.current!.getContext("2d")!; const p = pos(e); c.beginPath(); c.moveTo(p.x, p.y); }} onPointerMove={(e) => { if (!drawing.current) return; const c = canvasRef.current!.getContext("2d")!; const p = pos(e); c.lineWidth = 2; c.lineTo(p.x, p.y); c.stroke(); }} onPointerUp={() => { drawing.current = false; }} />
    <div className="mt-2 flex gap-2"><Button type="button" className="min-w-0 flex-1" onClick={() => salvarEvidencia("assinatura", canvasRef.current!.toDataURL("image/png"))}>Salvar assinatura</Button><Button type="button" variant="outline" onClick={() => canvasRef.current!.getContext("2d")!.clearRect(0, 0, 640, 180)}>Limpar</Button></div></div>
    <label className="block"><span className="micro-label">Foto de evidência</span><Input type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => salvarEvidencia("foto", String(r.result)); r.readAsDataURL(f); }} /></label>
    <div className="flex gap-2"><Input className="min-w-0 flex-1" placeholder="Registrar ocorrência (opcional)" value={ocorrencia} onChange={(e) => setOcorrencia(e.target.value)} /><Button type="button" variant="destructive" onClick={async () => { if (!ocorrencia.trim()) return; const { error } = await supabase.from("ocorrencias").insert({ entrega_id: entregaId, motivo: ocorrencia }); if (error) toast.error(error.message); else { toast.success("Ocorrência registrada"); setOcorrencia(""); } }}>Ocorrência</Button></div>
    <Button type="button" variant="outline" className="w-full" onClick={capturarGps}>Capturar GPS</Button>{gps && <p className="text-sm text-muted-foreground">{gps}</p>}
  </div>);
}
