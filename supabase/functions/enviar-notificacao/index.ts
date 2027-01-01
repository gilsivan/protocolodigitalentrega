// Edge Function protegida: somente admin autenticado.
// Secrets obrigatórios: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// FIREBASE_SERVICE_ACCOUNT_JSON (JSON completo da conta de serviço).
// Sem Firebase configurado retorna 503 e registra auditoria, sem fingir envio.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
function b64url(data: string | ArrayBuffer) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let bin = ""; bytes.forEach((b) => bin += String.fromCharCode(b));
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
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
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  const url = Deno.env.get("SUPABASE_URL"); const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return json({ erro: "Servidor sem configuração Supabase." }, 503);
  const admin = createClient(url, service);
  const auth = req.headers.get("Authorization") ?? "";
  const { data: { user } } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!user) return json({ erro: "Faça login como administrador." }, 401);
  const { data: papel } = await admin.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
  if (!papel) return json({ erro: "Somente administrador pode enviar notificação." }, 403);
  const entrada = await req.json().catch(() => ({}));
  const publico = entrada.publico === "motorista" ? "motorista" : "todos_motoristas";
  const motoristaId = publico === "motorista" ? String(entrada.motoristaId ?? "") : null;
  const titulo = String(entrada.titulo ?? "").trim().slice(0, 120);
  const mensagem = String(entrada.mensagem ?? "").trim().slice(0, 500);
  if (!titulo || !mensagem || (publico === "motorista" && !motoristaId)) return json({ erro: "Informe público, título e mensagem." }, 400);

  let consulta = admin.from("device_tokens").select("token,motorista_id").eq("ativo", true).eq("plataforma", "android");
  if (publico === "motorista") consulta = consulta.eq("motorista_id", motoristaId);
  else {
    const { data: ativos } = await admin.from("motoristas").select("id").eq("status", "ativo");
    const ids = (ativos ?? []).map((m: { id: string }) => m.id);
    consulta = consulta.in("motorista_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }
  const { data: tokens, error: erroTokens } = await consulta;
  if (erroTokens) return json({ erro: "Não foi possível ler os aparelhos cadastrados." }, 500);
  const registrar = async (status: string, enviados: number, falhas: number, erro: string | null) => {
    const { data } = await admin.from("notificacoes_enviadas").insert({ enviado_por: user.id, publico, motorista_id: motoristaId, titulo, mensagem, tokens_alvo: tokens?.length ?? 0, enviados, falhas, status, erro }).select("id").single();
    return data?.id;
  };
  if (!tokens?.length) { const id = await registrar("sem_tokens", 0, 0, "Nenhum aparelho Android cadastrado para este público."); return json({ id, status: "sem_tokens", enviados: 0, falhas: 0, tokensAlvo: 0 }); }
  const bruto = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (!bruto) { const id = await registrar("sem_configuracao", 0, tokens.length, "FIREBASE_SERVICE_ACCOUNT_JSON não configurado no servidor."); return json({ id, status: "sem_configuracao", erro: "Firebase ainda não configurado no servidor. Nenhuma notificação foi enviada." }, 503); }
  let conta: { project_id: string; client_email: string; private_key: string };
  try { conta = JSON.parse(bruto); } catch { return json({ erro: "Conta de serviço Firebase inválida no servidor." }, 503); }
  let acesso: string;
  try { acesso = await tokenGoogle(conta); } catch (e) { const erro = e instanceof Error ? e.message : "Falha ao autenticar no Firebase."; const id = await registrar("erro", 0, tokens.length, erro); return json({ id, status: "erro", erro }, 502); }
  let enviados = 0; let falhas = 0;
  for (const item of tokens) {
    const resp = await fetch(`https://fcm.googleapis.com/v1/projects/${conta.project_id}/messages:send`, {
      method: "POST", headers: { Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token: item.token, notification: { title: titulo, body: mensagem }, android: { priority: "HIGH", notification: { channel_id: "pde_motorista" } }, data: { destino: "/app" } } }),
    }).catch(() => null);
    if (resp?.ok) enviados++; else { falhas++; if (resp?.status === 404) await admin.from("device_tokens").update({ ativo: false }).eq("token", item.token); }
  }
  const status = falhas === 0 ? "enviado" : enviados > 0 ? "parcial" : "erro";
  const id = await registrar(status, enviados, falhas, falhas ? `${falhas} aparelho(s) recusaram ou estavam inválidos.` : null);
  return json({ id, status, enviados, falhas, tokensAlvo: tokens.length });
});
