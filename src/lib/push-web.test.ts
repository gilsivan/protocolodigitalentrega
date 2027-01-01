import { describe, expect, test } from "bun:test";
import { configPushWeb } from "./push-web";

const completo = {
  VITE_FIREBASE_API_KEY: "api",
  VITE_FIREBASE_AUTH_DOMAIN: "pde.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "pde",
  VITE_FIREBASE_MESSAGING_SENDER_ID: "123",
  VITE_FIREBASE_APP_ID: "1:123:web:abc",
  VITE_FIREBASE_VAPID_KEY: "vapid",
};

describe("configPushWeb", () => {
  test("sem variáveis retorna null (push web desligado)", () => {
    expect(configPushWeb({})).toBeNull();
  });

  test("variável faltando ou vazia retorna null", () => {
    expect(configPushWeb({ ...completo, VITE_FIREBASE_VAPID_KEY: undefined })).toBeNull();
    expect(configPushWeb({ ...completo, VITE_FIREBASE_API_KEY: "  " })).toBeNull();
  });

  test("configuração completa é aceita", () => {
    expect(configPushWeb(completo)).toEqual({
      apiKey: "api",
      authDomain: "pde.firebaseapp.com",
      projectId: "pde",
      messagingSenderId: "123",
      appId: "1:123:web:abc",
      vapidKey: "vapid",
    });
  });
});
