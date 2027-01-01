import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { LocalNotifications } from "@capacitor/local-notifications";
import { PushNotifications } from "@capacitor/push-notifications";
import { Network } from "@capacitor/network";
import { Geolocation } from "@capacitor/geolocation";
import { supabase } from "@/integrations/supabase/client";
import { lerFilaOffline, sincronizarFilaOffline } from "@/lib/fila-offline";

export const ehAppNativo = () => Capacitor.isNativePlatform();
export async function vibrarConfirmacao() { if (ehAppNativo()) await Haptics.notification({ type: NotificationType.Success }).catch(() => {}); }
export async function vibrarErro() { if (ehAppNativo()) await Haptics.notification({ type: NotificationType.Error }).catch(() => {}); }
export async function vibrarToque() { if (ehAppNativo()) await Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); }

export async function tirarFotoNativa(): Promise<string | null> {
  if (!ehAppNativo()) return null;
  const foto = await Camera.getPhoto({ quality: 82, width: 1600, allowEditing: false, resultType: CameraResultType.DataUrl, source: CameraSource.Camera, saveToGallery: false });
  return foto.dataUrl ?? null;
}
export async function posicaoNativa(): Promise<{ lat: number; lng: number } | null> {
  if (!ehAppNativo()) return null;
  try {
    const permissao = await Geolocation.requestPermissions();
    if (permissao.location === "denied" && permissao.coarseLocation === "denied") return null;
    const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch { return null; }
}
async function garantirPermissaoNotificacao(): Promise<boolean> {
  if (!ehAppNativo()) return false;
  try {
    let status = await LocalNotifications.checkPermissions();
    if (status.display !== "granted") status = await LocalNotifications.requestPermissions();
    return status.display === "granted";
  } catch { return false; }
}
export async function avisarFilaOffline() {
  const total = (await lerFilaOffline()).length;
  if (!total || !(await garantirPermissaoNotificacao())) return;
  await LocalNotifications.schedule({ notifications: [{ id: 7101, title: "PDE aguardando sincronização", body: `${total} item(ns) guardado(s) no aparelho. Eles serão enviados quando a internet voltar.`, channelId: "pde_motorista" }] }).catch(() => {});
}
export async function agendarLembreteJornadaAberta() {
  if (!(await garantirPermissaoNotificacao())) return;
  const quando = new Date(); quando.setHours(18, 0, 0, 0);
  if (quando.getTime() <= Date.now()) quando.setTime(Date.now() + 60 * 60 * 1000);
  await LocalNotifications.schedule({ notifications: [{ id: 7102, title: "Jornada de KM ainda aberta", body: "Feche o KM final do hodômetro quando terminar o dia.", channelId: "pde_motorista", schedule: { at: quando } }] }).catch(() => {});
}
export async function cancelarLembreteJornada() {
  if (ehAppNativo()) await LocalNotifications.cancel({ notifications: [{ id: 7102 }] }).catch(() => {});
}
export type VinculoPush = { motoristaId?: string | null; lojaId?: string | null };

let pushIniciado = false;
// Registro push no app Android para qualquer papel: motorista recebe
// nova entrega, loja/admin recebem entrega concluída. O token fica
// vinculado ao usuário e ao papel (motorista_id ou loja_id).
export async function iniciarPushUsuario(userId: string, vinculo: VinculoPush) {
  if (!ehAppNativo() || pushIniciado) return;
  pushIniciado = true;
  try {
    await LocalNotifications.createChannel({ id: "pde_motorista", name: "PDE Avisos", description: "Avisos de entrega, jornada e sincronização", importance: 4, visibility: 1 }).catch(() => {});
    let permissao = await PushNotifications.checkPermissions();
    if (permissao.receive !== "granted") permissao = await PushNotifications.requestPermissions();
    if (permissao.receive !== "granted") return;
    await PushNotifications.addListener("registration", async ({ value }) => {
      await supabase.from("device_tokens" as never).upsert({
        user_id: userId,
        motorista_id: vinculo.motoristaId ?? null,
        loja_id: vinculo.lojaId ?? null,
        token: value, plataforma: "android", ativo: true, atualizado_em: new Date().toISOString(),
      } as never, { onConflict: "token" });
    });
    await PushNotifications.addListener("registrationError", () => { /* sem Firebase configurado, app continua */ });
    // Toque no push abre direto a entrega (destino validado: só rota interna).
    await PushNotifications.addListener("pushNotificationActionPerformed", (acao) => {
      const destino = acao.notification.data?.destino;
      if (typeof destino === "string" && destino.startsWith("/app")) {
        window.location.assign(destino);
      }
    });
    await PushNotifications.register();
  } catch { /* notificação nunca bloqueia o portal */ }
}
export async function iniciarPushMotorista(userId: string, motoristaId: string | null) {
  return iniciarPushUsuario(userId, { motoristaId });
}
export async function iniciarSincronizacaoNativa() {
  const tentar = async () => { const r = await sincronizarFilaOffline(); if (r.restantes) await avisarFilaOffline(); };
  void tentar();
  if (ehAppNativo()) await Network.addListener("networkStatusChange", (s) => { if (s.connected) void tentar(); }).catch(() => {});
  else window.addEventListener("online", () => void tentar());
}
