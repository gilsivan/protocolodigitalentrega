import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "br.com.nuvilla.pde.motorista",
  appName: "PDE Motorista",
  webDir: "capacitor-web",
  server: { url: "https://pde.nuvilla.com.br/app", cleartext: false },
  android: { allowMixedContent: false },
  plugins: { PushNotifications: { presentationOptions: ["badge", "sound", "alert"] } },
};
export default config;
