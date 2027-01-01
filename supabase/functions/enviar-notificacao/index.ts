// Edge Function de push PDE.
//
// Modos:
// 1. Manual (admin autenticado): { publico, motoristaId?, titulo, mensagem }
// 2. Automático por entrega (admin, loja dona ou motorista da entrega):
//    { acao: "entrega", entregaId } — processa eventos pendentes da entrega.
//    Eventos: nova entrega/troca de motorista avisa o motorista;
//    entrega concluída avisa os usuários da loja dona e os admins.
// 3. Retry de pendentes (admin: todos; loja: só as dela;
//    motorista: só as entregas dele): { acao: "pendentes" }
// 4. Interno via pg_net (header x-pde-internal-secret igual ao secret
//    PDE_PUSH_INTERNAL_SECRET): { acao: "evento", eventoId }
//
// O evento nasce no trigger do banco (outbox). Aqui ele é reivindicado
// uma única vez (pendente -> processando), então disparo duplicado
// (pg_net + frontend) não duplica o push.
//
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// FIREBASE_SERVICE_ACCOUNT_JSON e, opcional, PDE_PUSH_INTERNAL_SECRET.
// verify_jwt desligado no config.toml porque o pg_net não manda JWT;
// toda autenticação é validada aqui dentro.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-pde-internal-secret" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const STATUS_ABERTOS = ["pendente", "motorista_atribuido", "em_preparacao", "em_rota"];
const STATUS_CONCLUIDOS = ["entregue", "confirmada"];

function b64url(data: string | ArrayBuffer) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let bin = ""; bytes.forEach((b) => bin += String.fromCharCode(b));
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function segredoConfere(recebido: string | null, esperado: string | undefined) {
  if (!recebido || !esperado || recebido.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < recebido.length; i++) diff |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  return diff === 0;
}
async function tokenGoogle(conta: { client_email: string; private_key: string }) {
  const agora = Math.floor(Date.now() / 1000);
  const cab = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = b64url(JSON.stringify({ iss: conta.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: agora, exp: agora + 3600 }));
  const pem = conta.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(`${cab}.${corpo}`));
  const jwt = `${cab}.${corpo}.${b64url(assinatura)}`;
  const resp = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }) });
  if (!resp.ok) throw new Error(`Google OAuth recusou a conta de serviço (${resp.status}).`);
  return (await resp.json()).access_token as string;
}

type Admin = ReturnType<typeof createClient>;
type Resultado = { id?: string; status: string; enviados: number; falhas: number; tokensAlvo: number; erro?: string };

type TokenAlvo = { token: string; plataforma: string };

async function tokensDoPublico(admin: Admin, opcoes: {
  publico: "motorista" | "todos_motoristas" | "loja";
  motoristaId: string | null;
  lojaId: string | null;
}): Promise<TokenAlvo[] | null> {
  const base = () => admin.from("device_tokens")
    .select("token,plataforma").eq("ativo", true).in("plataforma", ["android", "web"]);
  if (opcoes.publico === "motorista") {
    const { data, error } = await base().eq("motorista_id", opcoes.motoristaId);
    return error ? null : (data ?? []);
  }
  if (opcoes.publico === "todos_motoristas") {
    const { data: ativos } = await admin.from("motoristas").select("id").eq("status", "ativo");
    const ids = (ativos ?? []).map((m: { id: string }) => m.id);
    const { data, error } = await base()
      .in("motorista_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    return error ? null : (data ?? []);
  }
  // Loja dona: aparelhos dos usuários com papel loja desta loja, do
  // usuário vinculado em lojas.user_id e dos administradores, mais
  // qualquer token gravado direto com o loja_id. Sem duplicar token.
  const [{ data: papeis }, { data: loja }] = await Promise.all([
    admin.from("user_roles").select("user_id,role,loja_id"),
    admin.from("lojas").select("user_id").eq("id", opcoes.lojaId).maybeSingle(),
  ]);
  const usuarios = new Set<string>();
  for (const p of papeis ?? []) {
    if (p.role === "admin" || (p.role === "loja" && p.loja_id === opcoes.lojaId)) {
      usuarios.add(p.user_id);
    }
  }
  if (loja?.user_id) usuarios.add(loja.user_id);
  const [porUsuario, porLoja] = await Promise.all([
    usuarios.size
      ? base().in("user_id", [...usuarios])
      : Promise.resolve({ data: [] as TokenAlvo[], error: null }),
    base().eq("loja_id", opcoes.lojaId),
  ]);
  if (porUsuario.error || porLoja.error) return null;
  const unicos = new Map<string, TokenAlvo>();
  for (const t of [...(porUsuario.data ?? []), ...(porLoja.data ?? [])]) {
    unicos.set(t.token, t);
  }
  return [...unicos.values()];
}

async function enviarPush(admin: Admin, opcoes: {
  enviadoPor: string | null;
  publico: "motorista" | "todos_motoristas" | "loja";
  motoristaId: string | null;
  lojaId?: string | null;
  titulo: string;
  mensagem: string;
  destino: string;
  entregaId?: string | null;
  origem: "manual" | "automatica";
}): Promise<Resultado> {
  const tokens = await tokensDoPublico(admin, {
    publico: opcoes.publico,
    motoristaId: opcoes.motoristaId,
    lojaId: opcoes.lojaId ?? null,
  });
  if (!tokens) return { status: "erro", enviados: 0, falhas: 0, tokensAlvo: 0, erro: "Não foi possível ler os aparelhos cadastrados." };

  const registrar = async (status: string, enviados: number, falhas: number, erro: string | null) => {
    const { data } = await admin.from("notificacoes_enviadas").insert({
      enviado_por: opcoes.enviadoPor, publico: opcoes.publico, motorista_id: opcoes.motoristaId,
      loja_id: opcoes.lojaId ?? null,
      titulo: opcoes.titulo, mensagem: opcoes.mensagem, tokens_alvo: tokens.length,
      enviados, falhas, status, erro, entrega_id: opcoes.entregaId ?? null, origem: opcoes.origem,
    }).select("id").single();
    return data?.id as string | undefined;
  };

  if (!tokens.length) {
    const erro = "Nenhum aparelho cadastrado para este público.";
    const id = await registrar("sem_tokens", 0, 0, erro);
    return { id, status: "sem_tokens", enviados: 0, falhas: 0, tokensAlvo: 0, erro };
  }
  const bruto = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (!bruto) {
    const erro = "Firebase ainda não configurado no servidor. Nenhuma notificação foi enviada.";
    const id = await registrar("sem_configuracao", 0, tokens.length, erro);
    return { id, status: "sem_configuracao", enviados: 0, falhas: tokens.length, tokensAlvo: tokens.length, erro };
  }
  let conta: { project_id: string; client_email: string; private_key: string };
  try { conta = JSON.parse(bruto); } catch {
    const erro = "Conta de serviço Firebase inválida no servidor.";
    const id = await registrar("erro", 0, tokens.length, erro);
    return { id, status: "erro", enviados: 0, falhas: tokens.length, tokensAlvo: tokens.length, erro };
  }
  let acesso: string;
  try { acesso = await tokenGoogle(conta); } catch (e) {
    const erro = e instanceof Error ? e.message : "Falha ao autenticar no Firebase.";
    const id = await registrar("erro", 0, tokens.length, erro);
    return { id, status: "erro", enviados: 0, falhas: tokens.length, tokensAlvo: tokens.length, erro };
  }
  let enviados = 0; let falhas = 0;
  for (const item of tokens) {
    const resp = await fetch(`https://fcm.googleapis.com/v1/projects/${conta.project_id}/messages:send`, {
      method: "POST", headers: { Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: item.token,
          notification: { title: opcoes.titulo, body: opcoes.mensagem },
          android: { priority: "HIGH", notification: { channel_id: "pde_motorista" } },
          webpush: {
            notification: { title: opcoes.titulo, body: opcoes.mensagem, icon: "/icon-192.png" },
            fcm_options: { link: opcoes.destino },
          },
          data: { destino: opcoes.destino, ...(opcoes.entregaId ? { entrega_id: opcoes.entregaId } : {}) },
        },
      }),
    }).catch(() => null);
    if (resp?.ok) enviados++;
    else {
      falhas++;
      if (resp?.status === 404) await admin.from("device_tokens").update({ ativo: false }).eq("token", item.token);
    }
  }
  const status = falhas === 0 ? "enviado" : enviados > 0 ? "parcial" : "erro";
  const erro = falhas ? `${falhas} aparelho(s) recusaram ou estavam inválidos.` : null;
  const id = await registrar(status, enviados, falhas, erro);
  return { id, status, enviados, falhas, tokensAlvo: tokens.length, ...(erro ? { erro } : {}) };
}

// Reivindica e processa UM evento do outbox. Retorna null quando outro
// disparo já reivindicou (sem duplicar push).
async function processarEvento(admin: Admin, eventoId: string, enviadoPor: string | null) {
  const limiteStale = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data: evento } = await admin.from("notificacoes_entrega_eventos")
    .select("id,entrega_id,motorista_id,loja_id,tipo,status,tentativas,processando_desde")
    .eq("id", eventoId).maybeSingle();
  if (!evento) return { eventoId, status: "inexistente" };
  const reivindicavel = evento.status === "pendente"
    || (evento.status === "processando" && evento.processando_desde && evento.processando_desde < limiteStale);
  if (!reivindicavel) return { eventoId, status: evento.status, duplicado: true };

  const { data: reivindicado } = await admin.from("notificacoes_entrega_eventos")
    .update({ status: "processando", processando_desde: new Date().toISOString(), tentativas: (evento.tentativas ?? 0) + 1 })
    .eq("id", eventoId)
    .or(`status.eq.pendente,and(status.eq.processando,processando_desde.lt.${limiteStale})`)
    .select("id").maybeSingle();
  if (!reivindicado) return { eventoId, status: "processando", duplicado: true };

  const finalizar = async (status: string, erro: string | null, notificacaoId?: string) => {
    await admin.from("notificacoes_entrega_eventos").update({
      status, erro, notificacao_id: notificacaoId ?? null,
      processado_em: new Date().toISOString(), processando_desde: null,
    }).eq("id", eventoId);
  };

  const { data: entrega } = await admin.from("entregas")
    .select("id,numero_pedido,cliente_nome,motorista_id,loja_id,status")
    .eq("id", evento.entrega_id).maybeSingle();
  const { data: lojaDaEntrega } = entrega?.loja_id
    ? await admin.from("lojas").select("nome_fantasia,razao_social").eq("id", entrega.loja_id).maybeSingle()
    : { data: null };
  const nomeLoja = lojaDaEntrega?.nome_fantasia?.trim() || lojaDaEntrega?.razao_social?.trim() || null;
  const prefixoLoja = nomeLoja ? `Loja ${nomeLoja} · ` : "";

  let resultado: Resultado;
  if (evento.tipo === "entrega_concluida") {
    // Conclusão: avisa a loja dona. Entrega cancelada, reaberta ou
    // de outra loja no momento do envio: evento obsoleto, sem push.
    // Contestada depois de entregue não apaga a conclusão.
    const lojaId = evento.loja_id ?? entrega?.loja_id ?? null;
    if (!entrega || !lojaId || entrega.loja_id !== lojaId
        || (!STATUS_CONCLUIDOS.includes(entrega.status) && entrega.status !== "contestada")) {
      await finalizar("obsoleto", "Entrega não está concluída para esta loja no momento do envio.");
      return { eventoId, status: "obsoleto" };
    }
    resultado = await enviarPush(admin, {
      enviadoPor,
      publico: "loja",
      motoristaId: evento.motorista_id ?? entrega.motorista_id ?? null,
      lojaId,
      titulo: "Entrega concluída",
      mensagem: `${prefixoLoja}Pedido ${entrega.numero_pedido} entregue para ${entrega.cliente_nome}`,
      destino: `/app/entregas/${entrega.id}`,
      entregaId: entrega.id,
      origem: "automatica",
    });
  } else {
    // Motorista trocou de novo, entrega cancelada/encerrada ou sumiu:
    // evento obsoleto, sem push para quem não está mais com a entrega.
    if (!entrega || entrega.motorista_id !== evento.motorista_id || !STATUS_ABERTOS.includes(entrega.status)) {
      await finalizar("obsoleto", "Entrega sem este motorista ou já encerrada no momento do envio.");
      return { eventoId, status: "obsoleto" };
    }
    resultado = await enviarPush(admin, {
      enviadoPor,
      publico: "motorista",
      motoristaId: evento.motorista_id,
      titulo: "Nova entrega",
      mensagem: `${prefixoLoja}Pedido ${entrega.numero_pedido} para ${entrega.cliente_nome}`,
      destino: `/app/entregas/${entrega.id}`,
      entregaId: entrega.id,
      origem: "automatica",
    });
  }
  // sem_configuracao/erro de autenticação: volta para pendente para o
  // próximo retry, sem fingir envio. Parcial/enviado/sem_tokens é final
  // (repetir duplicaria para quem já recebeu).
  const erroTransitorio = resultado.status === "sem_configuracao"
    || (resultado.status === "erro" && resultado.enviados === 0 && resultado.falhas === resultado.tokensAlvo && resultado.tokensAlvo > 0 && !resultado.erro?.includes("recusaram"));
  if (erroTransitorio && (evento.tentativas ?? 0) + 1 < 10) {
    await admin.from("notificacoes_entrega_eventos").update({
      status: "pendente", erro: resultado.erro ?? null, processando_desde: null,
      notificacao_id: resultado.id ?? null,
    }).eq("id", eventoId);
    return { eventoId, ...resultado, status: "pendente" };
  }
  await finalizar(resultado.status, resultado.erro ?? null, resultado.id);
  return { eventoId, ...resultado };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const url = Deno.env.get("SUPABASE_URL"); const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return json({ erro: "Servidor sem configuração Supabase." }, 503);
  const admin = createClient(url, service);
  const entrada = await req.json().catch(() => ({}));

  // Interno (pg_net): segredo próprio, sem JWT de usuário.
  if (entrada.acao === "evento") {
    if (!segredoConfere(req.headers.get("x-pde-internal-secret"), Deno.env.get("PDE_PUSH_INTERNAL_SECRET"))) {
      return json({ erro: "Não autorizado." }, 401);
    }
    if (!entrada.eventoId) return json({ erro: "Informe o evento." }, 400);
    return json(await processarEvento(admin, String(entrada.eventoId), null));
  }

  const auth = req.headers.get("Authorization") ?? "";
  const { data: { user } } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!user) return json({ erro: "Faça login para enviar notificação." }, 401);
  const { data: papeis } = await admin.from("user_roles").select("role,loja_id,motorista_id").eq("user_id", user.id);
  const ehAdmin = (papeis ?? []).some((p: { role: string }) => p.role === "admin");
  const lojaId = (papeis ?? []).find((p: { role: string; loja_id: string | null }) => p.role === "loja")?.loja_id ?? null;
  const motoristaId = (papeis ?? []).find((p: { role: string; motorista_id: string | null }) => p.role === "motorista")?.motorista_id ?? null;

  if (entrada.acao === "entrega" || entrada.acao === "pendentes") {
    // Quem dispara só pede o processamento: conteúdo e destinatário
    // são definidos pelo evento no banco, nunca por quem chamou.
    // Motorista entra porque é ele quem conclui a entrega.
    if (!ehAdmin && !lojaId && !motoristaId) return json({ erro: "Somente administrador, loja ou motorista podem disparar o push da entrega." }, 403);
    let consulta = admin.from("notificacoes_entrega_eventos")
      .select("id,entrega_id")
      .eq("status", "pendente")
      .order("criado_em", { ascending: true })
      .limit(entrada.acao === "entrega" ? 5 : 20);
    if (entrada.acao === "entrega") {
      if (!entrada.entregaId) return json({ erro: "Informe a entrega." }, 400);
      const { data: entrega } = await admin.from("entregas").select("id,loja_id,motorista_id").eq("id", String(entrada.entregaId)).maybeSingle();
      if (!entrega) return json({ erro: "Entrega não encontrada." }, 404);
      const pode = ehAdmin
        || (lojaId && entrega.loja_id === lojaId)
        || (motoristaId && entrega.motorista_id === motoristaId);
      if (!pode) return json({ erro: "Esta entrega não é sua." }, 403);
      consulta = consulta.eq("entrega_id", entrega.id);
    } else if (!ehAdmin && lojaId) {
      consulta = admin.from("notificacoes_entrega_eventos")
        .select("id,entrega_id,entregas!inner(loja_id)")
        .eq("status", "pendente")
        .eq("entregas.loja_id", lojaId)
        .order("criado_em", { ascending: true })
        .limit(20);
    } else if (!ehAdmin && motoristaId) {
      consulta = admin.from("notificacoes_entrega_eventos")
        .select("id,entrega_id,entregas!inner(motorista_id)")
        .eq("status", "pendente")
        .eq("entregas.motorista_id", motoristaId)
        .order("criado_em", { ascending: true })
        .limit(20);
    }
    const { data: eventos, error } = await consulta;
    if (error) return json({ erro: "Não foi possível ler os eventos pendentes." }, 500);
    const resultados = [];
    for (const evento of eventos ?? []) resultados.push(await processarEvento(admin, evento.id, user.id));
    return json({ processados: resultados.length, resultados });
  }

  // Manual: somente admin, como antes.
  if (!ehAdmin) return json({ erro: "Somente administrador pode enviar notificação." }, 403);
  const publico = entrada.publico === "motorista" ? "motorista" : "todos_motoristas";
  const motoristaManualId = publico === "motorista" ? String(entrada.motoristaId ?? "") : null;
  const titulo = String(entrada.titulo ?? "").trim().slice(0, 120);
  const mensagem = String(entrada.mensagem ?? "").trim().slice(0, 500);
  if (!titulo || !mensagem || (publico === "motorista" && !motoristaManualId)) return json({ erro: "Informe público, título e mensagem." }, 400);
  const resultado = await enviarPush(admin, {
    enviadoPor: user.id, publico, motoristaId: motoristaManualId, titulo, mensagem,
    destino: "/app", origem: "manual",
  });
  return json(resultado, resultado.status === "sem_configuracao" ? 503 : 200);
});
