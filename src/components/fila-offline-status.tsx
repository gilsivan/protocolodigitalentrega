import { useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { lerFilaOffline, ouvirFilaOffline, sincronizarFilaOffline } from "@/lib/fila-offline";
export function FilaOfflineStatus(){
 const [total,setTotal]=useState(0); const [tentando,setTentando]=useState(false);
 useEffect(()=>{ void lerFilaOffline().then(f=>setTotal(f.length)); return ouvirFilaOffline(setTotal); },[]);
 if(!total) return null;
 return <div className="mb-4 flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm" role="status">
  <span className="flex items-center gap-2"><CloudOff className="h-4 w-4"/><strong>{total} item(ns) aguardando sincronização.</strong> Guardado(s) neste aparelho.</span>
  <button type="button" disabled={tentando} onClick={async()=>{setTentando(true); const r=await sincronizarFilaOffline(); setTotal(r.restantes); setTentando(false);}} className="flex min-h-11 items-center gap-2 rounded-md border bg-background px-3 font-semibold select-none disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${tentando?"animate-spin":""}`}/> Tentar agora</button>
 </div>;
}
