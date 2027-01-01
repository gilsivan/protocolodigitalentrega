import { supabase } from "@/integrations/supabase/client";
import type { VinculoPush } from "@/lib/nativo";

// Push no navegador (FCM Web) para loja/admin receberem a entrega
// concluída sem depender do app Android.
//
// Precisa de um app Web no mesmo projeto Firebase e da chave VAPID
// (Cloud Messaging > Web Push certificates). Sem as variáveis abaixo
// nada acontece: nenhum prompt, nenhum erro, portal segue normal.
// Os valores são identificadores públicos do app, não segredo.
//
//   VITE_FIREBASE_API_KEY
//   VITE_FIREBASE_AUTH_DOMAIN
//   VITE_FIREBASE_PROJECT_ID
//   VITE_FIREBASE_MESSAGING_SENDER_ID
//   VITE_FIREBASE_APP_ID
//   VITE_FIREBASE_VAPID_KEY

export type ConfigPushWeb = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
};

export function configPushWeb(
  env: Record<string, string | undefined>,
): ConfigPushWeb | null {
  const config = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
    vapidKey: env.VITE_FIREBASE_VAPID_KEY,
  };
  if (Object.values(config).some((v) => !v?.trim())) return null;
  return config as ConfigPushWeb;
}

export function pushWebConfigurado(): boolean {
  return configPushWeb(import.meta.env) !== null
    && typeof window !== "undefined"
    && "Notification" in window
    && "serviceWorker" in navigator;
}

export function permissaoPushWeb(): NotificationPermission | "indisponivel" {
  if (typeof window === "undefined" || !("Notification" in window)) return "indisponivel";
  return Notification.permission;
}

const VERSAO_FIREBASE = "10.13.2";

// Registra o token FCM deste navegador para o usuário/papel.
// pedirPermissao só deve ser true a partir de um clique (botão
// "Ativar avisos"); na abertura do portal só registramos se a
// permissão já tiver sido concedida antes.
export async function registrarPushWeb(
  userId: string,
  vinculo: VinculoPush,
  pedirPermissao: boolean,
): Promise<boolean> {
  const config = configPushWeb(import.meta.env);
  if (!config || !pushWebConfigurado()) return false;
  try {
    if (Notification.permission === "default") {
      if (!pedirPermissao) return false;
      if ((await Notification.requestPermission()) !== "granted") return false;
    }
    if (Notification.permission !== "granted") return false;

    const consulta = new URLSearchParams({
      apiKey: config.apiKey,
      authDomain: config.authDomain,
      projectId: config.projectId,
      messagingSenderId: config.messagingSenderId,
      appId: config.appId,
    });
    const registroSw = await navigator.serviceWorker.register(
      `/firebase-messaging-sw.js?${consulta.toString()}`,
      { scope: "/firebase-cloud-messaging-push-scope" },
    );

    // SDK modular do Firebase direto do CDN oficial, sem entrar no
    // bundle de quem não usa push web.
    const base = `https://www.gstatic.com/firebasejs/${VERSAO_FIREBASE}`;
    const { initializeApp, getApps } = await import(/* @vite-ignore */ `${base}/firebase-app.js`);
    const { getMessaging, getToken, onMessage } = await import(/* @vite-ignore */ `${base}/firebase-messaging.js`);
    const app = getApps().length
      ? getApps()[0]
      : initializeApp({
          apiKey: config.apiKey,
          authDomain: config.authDomain,
          projectId: config.projectId,
          messagingSenderId: config.messagingSenderId,
          appId: config.appId,
        });
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: config.vapidKey,
      serviceWorkerRegistration: registroSw,
    });
    if (!token) return false;
    const { error } = await supabase.from("device_tokens" as never).upsert({
      user_id: userId,
      motorista_id: vinculo.motoristaId ?? null,
      loja_id: vinculo.lojaId ?? null,
      token,
      plataforma: "web",
      ativo: true,
      atualizado_em: new Date().toISOString(),
    } as never, { onConflict: "token" });
    if (error) return false;
    // Com o portal aberto, o aviso aparece como notificação do sistema.
    onMessage(messaging, (payload: { notification?: { title?: string; body?: string }; data?: { destino?: string } }) => {
      const titulo = payload.notification?.title ?? "PDE";
      void registroSw.showNotification(titulo, {
        body: payload.notification?.body ?? "",
        icon: "/icon-192.png",
        data: { destino: payload.data?.destino ?? "/app" },
      });
    });
    return true;
  } catch {
    // Push nunca bloqueia o portal.
    return false;
  }
}
