import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { EstadoErro } from "@/components/estado-erro";
import { ConfirmarAcao } from "@/components/confirmar-acao";

export const Route = createFileRoute("/app/notificacoes")({ component: NotificacoesPage });
const rotuloStatus: Record<string,string> = { enviado:"Enviado", parcial:"Parcial", erro:"Erro", sem_tokens:"Sem aparelhos", sem_configuracao:"Firebase não configurado", pendente:"Pendente" };

function NotificacoesPage() {
  const { role, loading } = useAuth(); const router = useRouter(); const qc = useQueryClient();
  const [publico, setPublico] = useState<"todos_motoristas"|"motorista">("todos_motoristas");
  const [motoristaId, setMotoristaId] = useState(""); const [titulo, setTitulo] = useState(""); const [mensagem, setMensagem] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  useEffect(()=>{ if(!loading && role!=="admin") router.navigate({to:"/app",replace:true}); },[loading,role,router]);
  const motoristas = useQuery({ queryKey:["notificacao-motoristas"], enabled:role==="admin", queryFn:async()=>{
    const {data,error}=await supabase.from("motoristas").select("id,nome,status").eq("status","ativo").order("nome"); if(error) throw error; return data??[];
  }});
  const historico = useQuery({ queryKey:["notificacoes-enviadas"], enabled:role==="admin", queryFn:async()=>{
    const {data,error}=await supabase.from("notificacoes_enviadas").select("id,publico,motorista_id,titulo,mensagem,tokens_alvo,enviados,falhas,status,erro,criado_em").order("criado_em",{ascending:false}).limit(30); if(error) throw error; return data??[];
  }});
  const enviar = useMutation({ mutationFn:async()=>{
      const {data,error}=await supabase.functions.invoke("enviar-notificacao",{body:{publico,motoristaId:motoristaId||null,titulo:titulo.trim(),mensagem:mensagem.trim()}});
      if(error) { const corpo=await (error as {context?:Response}).context?.json().catch(()=>null); throw new Error(corpo?.erro ?? "Não foi possível enviar. Confira se a função e o Firebase estão configurados."); }
      return data as {status:string;enviados:number;falhas:number;tokensAlvo:number};
    }, onSuccess:(r)=>{ setConfirmando(false); qc.invalidateQueries({queryKey:["notificacoes-enviadas"]});
      if(r.status==="sem_tokens") toast.error("Nenhum aparelho Android cadastrado para este público.");
      else if(r.falhas) toast.error(`Enviado para ${r.enviados} aparelho(s), com ${r.falhas} falha(s).`);
      else toast.success(`Notificação enviada para ${r.enviados} aparelho(s).`);
    }, onError:(e:Error)=>{ setConfirmando(false); qc.invalidateQueries({queryKey:["notificacoes-enviadas"]}); toast.error(e.message); }});
  if(role!=="admin") return null;
  const valido=titulo.trim() && mensagem.trim() && (publico==="todos_motoristas" || motoristaId);
  const nomeMotorista=(id:string|null)=>motoristas.data?.find(m=>m.id===id)?.nome ?? "Motorista";
  return <div className="mx-auto max-w-5xl space-y-5">
    <header><p className="micro-label">Sistema</p><h1 className="mt-1 font-serif text-3xl">Enviar notificação</h1><p className="mt-1 text-sm text-muted-foreground">Aviso push para o app Android do motorista. Quem negou permissão ou ainda não abriu o app não recebe.</p></header>
    <section className="painel space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Público">
        {([["todos_motoristas","Todos os motoristas"],["motorista","Motorista específico"]] as const).map(([valor,rotulo])=><button key={valor} type="button" role="radio" aria-checked={publico===valor} onClick={()=>setPublico(valor)} className={`min-h-12 rounded-md border px-4 text-left font-semibold select-none ${publico===valor?"border-bronze bg-bronze/10":""}`}>{rotulo}</button>)}
      </div>
      {publico==="motorista" && <label className="block"><span className="text-sm font-semibold">Motorista</span><select value={motoristaId} onChange={e=>setMotoristaId(e.target.value)} className="campo mt-1 min-h-12 w-full px-3"><option value="">Selecione</option>{motoristas.data?.map(m=><option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>}
      <label className="block"><span className="text-sm font-semibold">Título</span><input value={titulo} maxLength={120} onChange={e=>setTitulo(e.target.value)} className="campo mt-1 min-h-12 w-full px-3" placeholder="Ex.: Nova entrega atribuída" /></label>
      <label className="block"><span className="text-sm font-semibold">Mensagem</span><textarea value={mensagem} maxLength={500} onChange={e=>setMensagem(e.target.value)} className="campo mt-1 min-h-28 w-full px-3 py-3" placeholder="Texto curto e direto para o motorista." /></label>
      <button type="button" disabled={!valido||enviar.isPending} onClick={()=>setConfirmando(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50 select-none">{enviar.isPending?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>} Enviar notificação</button>
    </section>
    <section className="painel p-5"><h2 className="font-semibold">Últimos envios</h2>
      {historico.isError ? <EstadoErro titulo="Não foi possível carregar os envios" descricao="O histórico não foi zerado. Tente de novo." onTentarNovamente={()=>void historico.refetch()} tentando={historico.isFetching}/> :
       historico.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Carregando...</p> :
       !historico.data?.length ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma notificação enviada ainda.</p> :
       <div className="mt-3 divide-y">{historico.data.map(n=><article key={n.id} className="py-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{n.titulo}</strong><span className="rounded-full border px-2 py-0.5 text-xs font-semibold">{rotuloStatus[n.status]??n.status}</span></div><p className="mt-1 text-muted-foreground">{n.mensagem}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(n.criado_em).toLocaleString("pt-BR")} · {n.publico==="motorista"?nomeMotorista(n.motorista_id):"Todos os motoristas"} · {n.enviados} enviado(s), {n.falhas} falha(s), {n.tokens_alvo} aparelho(s){n.erro?` · ${n.erro}`:""}</p></article>)}</div>}
    </section>
    <ConfirmarAcao aberto={confirmando} titulo="Enviar esta notificação?" descricao={publico==="todos_motoristas"?"Todos os motoristas ativos com app Android cadastrado receberão o aviso.":"Somente o motorista selecionado receberá o aviso."} rotuloConfirmar="Enviar agora" onAbertoChange={setConfirmando} pendente={enviar.isPending} onConfirmar={()=>enviar.mutate()} />
  </div>;
}
