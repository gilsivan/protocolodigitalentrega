import { useEffect, useRef, useState } from "react";

export function deveCachear(url: string, origem: string, metodo = "GET"): boolean {
  if (metodo !== "GET") return false;
  try {
    const u = new URL(url, origem);
    if (u.origin !== new URL(origem).origin) return false;
    return /\.(?:png|jpg|jpeg|svg|ico|webmanifest|woff2?)$/.test(u.pathname);
  } catch {
    return false;
  }
}

export function registrarServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (window.location.hostname === "localhost") return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  });
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function useInstalarApp() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [instalado, setInstalado] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalado(standalone);
    const aoPedir = (e: Event) => { e.preventDefault(); setPrompt(e as BeforeInstallPromptEvent); };
    const aoInstalar = () => { setInstalado(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", aoPedir);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPedir);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);
  const ehIos = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
  return {
    instalado,
    ehIos,
    podeInstalar: !!prompt,
    instalar: async () => {
      if (!prompt) return false;
      await prompt.prompt();
      const escolha = await prompt.userChoice;
      setPrompt(null);
      return escolha.outcome === "accepted";
    },
  };
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const sim = () => setOnline(true);
    const nao = () => setOnline(false);
    window.addEventListener("online", sim);
    window.addEventListener("offline", nao);
    return () => { window.removeEventListener("online", sim); window.removeEventListener("offline", nao); };
  }, []);
  return online;
}

/** Mantem a tela acesa durante a rota, quando o aparelho permite. */
export function useWakeLock(ativo: boolean): "ativo" | "indisponivel" | "desligado" {
  const [estado, setEstado] = useState<"ativo" | "indisponivel" | "desligado">("desligado");
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  useEffect(() => {
    if (!ativo) { setEstado("desligado"); return; }
    let cancelado = false;
    async function pedir() {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (tipo: "screen") => Promise<{ release: () => Promise<void>; addEventListener: (t: string, f: () => void) => void }> } };
        if (!nav.wakeLock) { if (!cancelado) setEstado("indisponivel"); return; }
        const novo = await nav.wakeLock.request("screen");
        if (cancelado) { await novo.release(); return; }
        lock.current = novo;
        setEstado("ativo");
        novo.addEventListener("release", () => { if (!cancelado && document.visibilityState === "visible") void pedir(); });
      } catch {
        if (!cancelado) setEstado("indisponivel");
      }
    }
    void pedir();
    const aoVoltar = () => { if (document.visibilityState === "visible") void pedir(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", aoVoltar);
      void lock.current?.release().catch(() => undefined);
      lock.current = null;
    };
  }, [ativo]);
  return estado;
}
